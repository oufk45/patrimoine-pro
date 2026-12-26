import { useMemo } from 'react'
import { Area, AreaChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { usePrivacy } from '../../context/PrivacyContext'
import { formatDay, formatSignedPct } from '../../lib/format'
import { buildSeries, periodPerformance } from '../../lib/journal'
import type { EnvelopeFilter, Period, Portfolio, SeriesPoint } from '../../types'
import { Perf } from '../ui/Perf'
import { Segmented } from '../ui/Segmented'

const PERIODS: { id: Period; label: string; suffix: string }[] = [
  { id: '1M', label: '1M', suffix: '1 mois hors apports' },
  { id: '6M', label: '6M', suffix: '6 mois hors apports' },
  { id: '1Y', label: '1A', suffix: '1 an hors apports' },
  { id: 'ALL', label: 'Tout', suffix: "depuis l'achat" },
]

const TITLES: Record<EnvelopeFilter, string> = {
  ALL: 'Patrimoine net',
  PEA: 'Valeur du PEA',
  CTO_CRYPTO: 'CTO et crypto',
  CASH: 'Liquidités',
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: SeriesPoint }[] }) {
  const { eur } = usePrivacy()
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="rounded-xl bg-pop px-3 py-2 shadow-lg ring-1 shadow-black/25 ring-line">
      <p className="text-[15px] font-semibold tabular-nums">{eur(point.value)}</p>
      <p className="text-[13px] text-muted">{formatDay(point.date)}</p>
    </div>
  )
}

interface Props {
  portfolio: Portfolio
  filter: EnvelopeFilter
  period: Period
  now: number
  onPeriod: (period: Period) => void
}

export function NetWorthCard({ portfolio, filter, period, now, onPeriod }: Props) {
  const { eur } = usePrivacy()
  const {
    points: series,
    start,
    truncated,
    snapshots,
  } = useMemo(() => buildSeries(portfolio, filter, period, now), [portfolio, filter, period, now])
  const last = series[series.length - 1]
  const { gain, pct } = useMemo(() => periodPerformance(portfolio, filter, period, now), [portfolio, filter, period, now])
  // Suivi plus récent que la période demandée : on annonce la vraie date de départ
  const suffix = period !== 'ALL' && truncated ? `depuis le ${formatDay(start)}` : PERIODS.find((p) => p.id === period)!.suffix

  return (
    <section className="surface overflow-hidden pt-5">
      <div className="px-5">
        <h2 className="text-[15px] text-muted">{TITLES[filter]}</h2>
        <p className="mt-1 text-[clamp(40px,12.3vw,50px)] leading-none font-semibold tracking-tight whitespace-nowrap">
          {eur(last.value)}
        </p>
        <p className="mt-3 flex min-h-6 flex-wrap items-center gap-x-2 text-[15px]">
          {pct === null ? (
            <span className="text-muted">Disponibles immédiatement</span>
          ) : (
            <>
              <span className="font-semibold">
                <Perf value={gain}>
                  {eur(gain, { signed: true })} ({formatSignedPct(pct)})
                </Perf>
              </span>
              <span className="text-[13px] text-muted">{suffix}</span>
            </>
          )}
        </p>
      </div>

      <div className={`mt-3 ${snapshots < 2 ? 'h-28' : 'h-44'}`} role="img" aria-label={`Courbe d'évolution, ${eur(last.value)} aujourd'hui`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={series} margin={{ top: 10, right: 20, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <defs>
              <linearGradient id="net-worth-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-tint)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--color-tint)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="date" type="number" domain={['dataMin', 'dataMax']} hide />
            <YAxis hide domain={[(min: number) => min * 0.985, (max: number) => max * 1.01]} />
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--color-muted)', strokeWidth: 1 }} />
            <Area
              dataKey="value"
              type="monotone"
              // Bleu neutre : la courbe inclut les apports, seuls les gains sont en vert
              stroke="var(--color-tint)"
              strokeWidth={2}
              fill="url(#net-worth-fill)"
              activeDot={{ r: 5, fill: 'var(--color-tint)', stroke: 'var(--color-pop)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <ReferenceDot x={last.date} y={last.value} r={5} fill="var(--color-tint)" stroke="var(--color-pop)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="flex justify-between gap-4 px-5 pt-1 text-[13px] text-muted">
        <span>{formatDay(start)}</span>
        {snapshots < 2 ? <span className="text-right">Premier relevé enregistré</span> : <span>Aujourd'hui</span>}
      </div>
      <div className="p-3">
        <Segmented label="Période" options={PERIODS} value={period} onChange={onPeriod} />
      </div>
    </section>
  )
}
