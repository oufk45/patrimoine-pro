# PatrimoinePro V2 

PWA mobile-first de suivi patrimonial : React, TypeScript, Tailwind CSS 4, Recharts, Lucide.
Les données sont enregistrées sur l'appareil (IndexedDB) ; seules les préférences sont dans LocalStorage.

```bash
npm install
npm run dev           # développement, accessible depuis un téléphone sur le même réseau
npm run build         # vérification des types + PWA installable dans dist/
npm run preview       # sert dist/
npm run build:single  # aperçu en un seul fichier HTML dans dist-single/
```

## Mettre le site à jour

GitHub Pages sert la racine du dépôt, qui contient l'app compilée ; les sources sont dans `app/`. Après une modification : `cd app && npm install && npm run build:pages`, puis commit et push.

Aucun montant ne doit entrer dans le dépôt. Pour démarrer en local avec vos positions, créez `src/data/seed.local.json` (ignoré par Git).

## Brancher Supabase

1. Créer un projet sur supabase.com (région européenne conseillée).
2. SQL Editor : coller et exécuter `supabase/migrations/20261226000000_portfolio.sql`.
3. Copier `.env.example` en `.env`, avec l'URL du projet et la clé publique (anon / publishable). Jamais `service_role`.
4. Une fois l'app hébergée : Authentication > URL Configuration > Site URL = adresse de l'app (liens reçus par e-mail).
5. Dans l'app : pastille d'en-tête > Créer un compte. Ensuite, désactiver les inscriptions dans Authentication.

Sans `.env`, l'app reste locale. Avec, elle démarre vide : importez votre export JSON avant ou après la connexion.

| Fichier | Rôle |
|---|---|
| `src/services/supabaseRepository.ts` | Cache, file d'attente hors ligne, résolution des conflits |
| `src/lib/syncQueue.ts` | Rejoue les saisies en attente sur l'état du serveur |
| `src/services/supabaseCloud.ts` | Compte et session (IndexedDB) |
| `src/Root.tsx` | Choisit le dépôt local ou Supabase |

## Organisation

| Dossier | Rôle |
|---|---|
| `src/data/positions.ts` | Positions de départ, catalogue BTC / ETH / SOL, libellés |
| `src/services/portfolioRepository.ts` | Contrat de stockage, seule dépendance de l'UI |
| `src/services/localRepository.ts` | Implémentation IndexedDB, repli en mémoire |
| `src/services/schema.ts` | Version du schéma, migrations, validation stricte |
| `src/services/budgetStore.ts` | Budget mensuel : validation et stockage IndexedDB |
| `src/services/assistant.ts` | Contrat de l'assistant et analyses locales, à remplacer par une Edge Function |
| `src/lib/portfolioSummary.ts` | Résumé structuré du portefeuille, doublons ETF |
| `src/lib/worldGeometry.ts` | Carte : d3-geo, TopoJSON world-atlas, codes ISO |
| `src/services/preferences.ts` | Préférences légères (LocalStorage) |
| `src/lib/journal.ts` | Réducteur, série du graphique, performance par période |
| `src/lib/` | Calculs purs : portefeuille, DCA, FIRE, formats, réponses de l'assistant |
| `src/context/` | Mode confidentialité (`usePrivacy().eur`) |
| `src/components/`, `src/tabs/` | Interface |

## Apparence

Toutes les couleurs sont dans `src/index.css` : `@theme` (sombre, par défaut) et `:root[data-appearance='light']` (clair). Le choix Sombre / Clair / Automatique se fait dans les réglages.

## Règles du journal

- `deposit` s'ajoute à la valeur et au montant investi ; `valuation` fixe la valeur constatée.
- `applyChange` est le seul endroit où une position change.
- Pour changer la forme des données : incrémenter `SCHEMA_VERSION` et ajouter `MIGRATIONS[ancienne version]`.

## Budget

- Un mois jamais ouvert reprend le précédent : charges décochées, lignes ponctuelles à zéro. Il n'est enregistré qu'à la première modification (`monthOf`).
- L'export JSON contient le budget (`budget`). Un fichier sans `positions` ne remplace que le budget ; un ancien export n'y touche pas.

## Limites

- Les investis de la crypto et du CTO sont déduits d'un pourcentage affiché, au centime près environ.
- La décomposition des ETF par pays (`src/data/exposure.ts`) est approximative et figée : à réviser une ou deux fois par an.
- Un compte supprimé côté Supabase efface aussi ses données ; exportez avant.
- Le budget n'est pas synchronisé par Supabase : il reste sur l'appareil.
- L'assistant suit des règles locales, sans modèle d'IA.
