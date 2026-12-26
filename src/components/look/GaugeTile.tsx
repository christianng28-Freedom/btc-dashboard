'use client'
import { ScoreDial } from '@/components/dashboard/ScoreScale'
import { Source, type State, Tile, type Tone, TONES, Waiting } from './tiles'
import { type Line, TimeChart } from './TimeChart'

/** Something else that bears on the same question, and whether it is a worry. */
export interface GaugeCheck {
  name: string
  value: string
  says: string
  worry: boolean
}

/** One question about the economy: a dial, the readings that back it or do not, and its past. */
export function GaugeTile({
  tone,
  state,
  question,
  measure,
  value,
  dial,
  detail,
  checks,
  lines,
  chartLabel,
  note,
  source,
  sourceHref,
  ...chart
}: {
  tone: Tone
  state: State
  question: string
  /** What the dial shows. */
  measure: string
  value?: number
  /** The ends of the dial and its zones, each named and ending at a value. */
  dial: { from: number; to: number; zones: Array<{ to: number; label: string; color: string }> }
  detail?: React.ReactNode
  checks: GaugeCheck[]
  lines: Line[]
  chartLabel: string
  note?: string
  source: string
  sourceHref: string
} & Pick<React.ComponentProps<typeof TimeChart>, 'format' | 'axis' | 'marks' | 'bands' | 'clip' | 'zero'>) {
  const at = (v: number) => ((v - dial.from) / (dial.to - dial.from)) * 100
  return (
    <Tile tone={tone}>
      <h3 className="font-(family-name:--font-display) text-lg leading-tight font-bold text-white">{question}</h3>
      <p className="mt-0.5 text-[13px] text-white/80">{measure}</p>
      {state === 'ready' && value != null ? (
        <>
          <ScoreDial score={Math.max(0, Math.min(100, at(value)))} text={chart.format(value)} name={measure} zones={dial.zones.map((z) => ({ ...z, to: at(z.to) }))} className="mx-auto mt-4 max-w-[230px]" />
          <p className="mt-2 text-center text-[13px] text-white/85">{detail}</p>
          <ul className="mt-4 divide-y divide-white/10 border-y border-white/10 text-[13px]">
            {checks.map((c) => (
              <li key={c.name} className="flex items-baseline gap-2 py-2">
                <span className="min-w-0 flex-1 text-white/85">{c.name}</span>
                <span className="font-semibold text-white tabular-nums">{c.value}</span>
                <span className="w-[8.5rem] text-white/85"><span aria-hidden className={c.worry ? 'text-down' : 'text-up'}>{c.worry ? '▲' : '✓'}</span> {c.says}</span>
              </li>
            ))}
          </ul>
          <h4 className="mt-4 mb-1 text-[13px] text-white/80">{chartLabel}</h4>
          <TimeChart {...chart} label={chartLabel} height={140} lines={lines.map((l) => (lines.length === 1 ? { color: TONES[tone].accent, ...l } : l))} />
        </>
      ) : (
        <div className="mt-4"><Waiting state={state === 'ready' ? 'error' : state} height={440} /></div>
      )}
      {note && <p className="mt-2 text-xs leading-relaxed text-white/75">{note}</p>}
      <Source href={sourceHref}>{source}</Source>
    </Tile>
  )
}
