'use client'
import { mix } from '@/components/home/color'
import { Panel } from '@/components/home/ui'
import { evaluateAlerts, type AlertInputs, type AlertPriority } from '@/lib/alerts'

const LEVELS: Record<AlertPriority, { mark: string; label: string; from: string }> = {
  critical: { mark: '▲', label: 'Act on this', from: '#9c4320' },
  warning: { mark: '◆', label: 'Watch', from: '#6b4a17' },
  info: { mark: '●', label: 'Good to know', from: '#27477f' },
}

/** What the figures are warning about now, on tiles as strong as the warning. */
export function KeyAlerts({ inputs }: { inputs: AlertInputs }) {
  const alerts = evaluateAlerts(inputs)

  // With figures missing, this must never read as an all-clear
  const missing: string[] = []
  if (inputs.rsi === undefined) missing.push('momentum')
  if (inputs.fearGreed === undefined) missing.push('sentiment')
  if (inputs.fundingRate === undefined && inputs.oiDeviationPct === undefined) missing.push('futures')

  return (
    <div className="space-y-3">
      {alerts.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
          {alerts.map((a) => {
            const level = LEVELS[a.priority]
            return (
              <li key={a.id} className="grid">
                <Panel from={level.from} to={mix(level.from, '#0f182c', 0.8)}>
                  <p className="flex items-center gap-2 text-[13px] text-white/85"><span aria-hidden>{level.mark}</span>{level.label}</p>
                  <div className="mt-1.5 flex items-baseline justify-between gap-3">
                    <h3 className="font-(family-name:--font-display) text-xl leading-tight font-bold tracking-tight text-white">{a.title}</h3>
                    {a.value && <span className="text-lg font-semibold whitespace-nowrap text-white tabular-nums">{a.value}</span>}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-white/85">{a.detail}</p>
                </Panel>
              </li>
            )
          })}
        </ul>
      )}
      {alerts.length === 0 && missing.length < 3 && (
        <Panel from="#11504f" to="#121c34">
          <p className="text-base font-semibold text-white">✓ Nothing is at an extreme right now.</p>
        </Panel>
      )}
      {missing.length > 0 && (
        <p className="text-sm text-serious">
          ▲ {missing.length === 3 ? 'The figures behind these alerts have not loaded, so none can be checked.' : `The ${missing.join(' and ')} figures have not loaded, so some alerts cannot be checked.`}
        </p>
      )}
    </div>
  )
}
