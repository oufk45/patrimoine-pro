import { AllocationCard } from '../components/dashboard/AllocationCard'
import { EmptyEnvelope } from '../components/dashboard/EmptyEnvelope'
import { FilterPills } from '../components/dashboard/FilterPills'
import { KpiCarousel } from '../components/dashboard/KpiCarousel'
import { NetWorthCard } from '../components/dashboard/NetWorthCard'
import { PositionList } from '../components/dashboard/PositionList'
import { filterPositions, totalValue } from '../lib/portfolio'
import type { EnvelopeFilter, Period, Portfolio } from '../types'

interface Props {
  portfolio: Portfolio
  now: number
  filter: EnvelopeFilter
  onFilter: (filter: EnvelopeFilter) => void
  period: Period
  onPeriod: (period: Period) => void
  onSelect: (id: string) => void
  onAdd: (targetId?: string) => void
  onImport: () => void
}

export function DashboardTab({ portfolio, now, filter, onFilter, period, onPeriod, onSelect, onAdd, onImport }: Props) {
  const { positions } = portfolio
  const visible = filterPositions(positions, filter)
  return (
    <div className="flex flex-col gap-3">
      <FilterPills value={filter} onChange={onFilter} />
      {visible.length === 0 ? (
        <EmptyEnvelope filter={filter} onAdd={onAdd} onImport={positions.length ? undefined : onImport} />
      ) : (
        <>
          <NetWorthCard portfolio={portfolio} filter={filter} period={period} now={now} onPeriod={onPeriod} />
          <KpiCarousel positions={visible} all={positions} />
          {totalValue(visible) > 0 && <AllocationCard positions={visible} />}
          <PositionList positions={visible} total={totalValue(positions)} onSelect={onSelect} />
        </>
      )}
    </div>
  )
}
