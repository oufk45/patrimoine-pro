-- PatrimoinePro : portefeuille privé par utilisateur.
-- À exécuter une fois dans Supabase > SQL Editor.

create table public.portfolios (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- Augmente à chaque écriture : détecte deux appareils qui enregistrent en même temps
  revision bigint not null default 0,
  schema_version integer not null default 1,
  updated_at timestamptz not null default now()
);

create table public.positions (
  user_id uuid not null default auth.uid() references public.portfolios (user_id) on delete cascade,
  id text not null check (length(id) between 1 and 64),
  ord integer not null,
  name text not null check (length(name) between 1 and 60),
  tag text not null check (length(tag) between 1 and 4),
  envelope text not null check (envelope in ('PEA', 'CTO', 'CRYPTO', 'CASH')),
  asset_class text not null check (asset_class in ('ETF', 'STOCK', 'CRYPTO', 'CASH')),
  value numeric(15, 2) not null check (value >= 0),
  cost numeric(15, 2) not null check (cost >= 0),
  exposure text check (length(exposure) <= 32),
  primary key (user_id, id)
);

create table public.operations (
  user_id uuid not null default auth.uid() references public.portfolios (user_id) on delete cascade,
  id text not null check (length(id) between 1 and 80),
  -- Ordre de saisie, utile quand deux écritures ont la même date
  ord bigint not null,
  date timestamptz not null,
  type text not null check (type in ('deposit', 'valuation')),
  account text not null check (account in ('PEA', 'CTO', 'CRYPTO', 'CASH')),
  -- Pas de clé étrangère : le journal survit à la clôture d'une ligne
  asset_id text not null check (length(asset_id) between 1 and 64),
  amount_eur numeric(15, 2) not null check (amount_eur >= 0),
  note text check (length(note) between 1 and 200),
  primary key (user_id, id)
);

-- Chacun ne voit et ne modifie que ses lignes
alter table public.portfolios enable row level security;
alter table public.positions enable row level security;
alter table public.operations enable row level security;

create policy "own portfolio" on public.portfolios for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own positions" on public.positions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own operations" on public.operations for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.portfolios, public.positions, public.operations from anon;
grant select, insert, update, delete on public.portfolios, public.positions, public.operations to authenticated;

-- Lecture complète et cohérente en un appel, sans la limite de 1000 lignes de l'API ; null si rien n'existe
create function public.load_portfolio() returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'revision', p.revision,
    'schemaVersion', p.schema_version,
    'updatedAt', p.updated_at,
    'positions', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', x.id, 'name', x.name, 'tag', x.tag, 'envelope', x.envelope,
        'assetClass', x.asset_class, 'value', x.value, 'cost', x.cost, 'exposure', x.exposure
      )) order by x.ord)
      from public.positions x where x.user_id = p.user_id), '[]'::jsonb),
    'operations', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', o.id, 'date', o.date, 'type', o.type, 'account', o.account,
        'assetId', o.asset_id, 'amountEur', o.amount_eur, 'note', o.note
      )) order by o.ord)
      from public.operations o where o.user_id = p.user_id), '[]'::jsonb)
  )
  from public.portfolios p
  where p.user_id = (select auth.uid());
$$;

-- Enregistre tout ou rien. Refuse (HTTP 409) si le serveur a changé depuis `base_revision`.
-- `removed` : identifiants à effacer du journal ; null = remplacer tout le journal.
create function public.save_portfolio(
  base_revision bigint,
  schema_version integer,
  positions jsonb,
  added jsonb,
  removed text[]
) returns bigint
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  current public.portfolios;
  last_ord bigint;
begin
  if uid is null then
    raise exception 'Connexion requise' using errcode = '42501';
  end if;

  insert into public.portfolios (user_id) values (uid) on conflict (user_id) do nothing;
  select * into current from public.portfolios p where p.user_id = uid for update;
  if current.revision <> base_revision then
    raise exception 'Le portefeuille a changé sur un autre appareil' using errcode = 'PT409';
  end if;
  if current.revision > 0 and current.schema_version > save_portfolio.schema_version then
    raise exception 'Application trop ancienne pour ces données' using errcode = 'PT426';
  end if;

  delete from public.positions x where x.user_id = uid;
  insert into public.positions (user_id, id, ord, name, tag, envelope, asset_class, value, cost, exposure)
  select uid, e ->> 'id', n, e ->> 'name', e ->> 'tag', e ->> 'envelope', e ->> 'assetClass',
         (e ->> 'value')::numeric, (e ->> 'cost')::numeric, e ->> 'exposure'
  from jsonb_array_elements(save_portfolio.positions) with ordinality as t (e, n);

  if removed is null then
    delete from public.operations o where o.user_id = uid;
  else
    delete from public.operations o where o.user_id = uid and o.id = any (removed);
  end if;
  select coalesce(max(o.ord), 0) into last_ord from public.operations o where o.user_id = uid;
  insert into public.operations (user_id, id, ord, date, type, account, asset_id, amount_eur, note)
  select uid, e ->> 'id', last_ord + n, (e ->> 'date')::timestamptz, e ->> 'type', e ->> 'account',
         e ->> 'assetId', (e ->> 'amountEur')::numeric, e ->> 'note'
  from jsonb_array_elements(added) with ordinality as t (e, n);

  update public.portfolios p
  set revision = p.revision + 1, schema_version = save_portfolio.schema_version, updated_at = now()
  where p.user_id = uid;
  return base_revision + 1;
end;
$$;

revoke execute on function public.load_portfolio() from public, anon;
revoke execute on function public.save_portfolio(bigint, integer, jsonb, jsonb, text[]) from public, anon;
grant execute on function public.load_portfolio() to authenticated;
grant execute on function public.save_portfolio(bigint, integer, jsonb, jsonb, text[]) to authenticated;
