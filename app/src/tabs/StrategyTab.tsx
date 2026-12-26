import type { ComponentProps } from 'react'
import { DcaCard } from '../components/strategy/DcaCard'
import { FireCard } from '../components/strategy/FireCard'

interface Props {
  dca: ComponentProps<typeof DcaCard>
  fire: ComponentProps<typeof FireCard>
}

export function StrategyTab({ dca, fire }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <DcaCard {...dca} />
      <FireCard {...fire} />
    </div>
  )
}
