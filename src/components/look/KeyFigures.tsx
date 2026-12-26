'use client'
import { latest } from './series'
import { pct, Tile, TONES, type Tone } from './tiles'
import type { Point } from './TimeChart'
import { signed } from '@/lib/format'

/** The row of figures that opens every tab. */
export interface KeyFigure {
  label: string
  /** Left out while it loads. */
  value?: string | null
  /** Its change over the tab's date range: teal up, orange down. */
  move?: { way: number; text: string } | null
  /** A line of context, under the change if there is one. */
  detail?: string | null
  series?: Point[]
}

const TONE_ORDER: Tone[] = ['ocean', 'teal', 'violet', 'plum', 'gold', 'ember']
const COLUMNS: Record<number, string> = { 3: 'grid-cols-3', 4: 'grid-cols-2 xl:grid-cols-4', 5: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5', 6: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-6' }

/**
 * A figure from a series that is already cut to the tab's date range: its last
 * reading, and how far it has moved since the first. Prices move in percent,
 * rates and scores in points.
 */
export function keyFigure(label: string, series: Point[], format: (v: number) => string, by: 'percent' | 'points' = 'percent', digits = 1): KeyFigure {
  const [first, last] = [series[0], latest(series)]
  if (!last) return { label }
  const way = last.value - first.value
  const times = last.value / first.value
  const text = by === 'points' ? signed(way, digits, ' pts') : times >= 10 ? `${times.toFixed(0)} times` : pct((way / Math.abs(first.value || 1)) * 100)
  return { label, value: format(last.value), series, move: series.length > 1 ? { way: /[1-9]/.test(text) ? way : 0, text } : null }
}

/** The shape of the period, with today marked. */
function Trail({ series, color }: { series: Point[]; color: string }) {
  const step = Math.ceil(series.length / 120)
  const values = series.filter((_, i) => (series.length - 1 - i) % step === 0).map((p) => p.value)
  const [lo, hi] = [Math.min(...values), Math.max(...values)]
  const y = (v: number) => 3 + (1 - (v - lo) / (hi - lo || 1)) * 30
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * 100).toFixed(2)} ${y(v).toFixed(2)}`).join('')
  return (
    <div aria-hidden className="scrub-wipe relative mt-3 mr-1 h-9">
      <svg viewBox="0 0 100 36" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        <path d={`${line}V36H0Z`} fill={color} opacity="0.18" />
        <path d={line} fill="none" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <span className="absolute -right-1 size-2 -translate-y-1/2 rounded-full" style={{ top: `${(y(values[values.length - 1]) / 36) * 100}%`, background: color }} />
    </div>
  )
}

export function KeyFigures({ figures }: { figures: KeyFigure[] }) {
  return (
    <div className={`grid gap-3 sm:gap-4 ${COLUMNS[figures.length] ?? COLUMNS[6]}`}>
      {figures.map(({ label, value, move, detail, series }, i) => {
        const tone = TONE_ORDER[i % TONE_ORDER.length]
        return (
          <Tile key={label} tone={tone}>
            <h3 className="text-[13px] text-white/80 sm:text-sm">{label}</h3>
            <div
              className="mt-1 font-(family-name:--font-display) leading-none font-bold tracking-tight whitespace-nowrap text-white"
              style={{ fontSize: `min(1.75rem, ${(100 / ((value?.length ?? 1) * 0.6)).toFixed(1)}cqi)` }}
            >
              {value ?? '…'}
            </div>
            {series && series.length > 1 && <Trail series={series} color={TONES[tone].accent} />}
            <div className="mt-auto min-h-7 pt-2 text-[13px] text-white/85 tabular-nums">
              {move && <p>{move.way ? <><span aria-hidden className={move.way > 0 ? 'text-up' : 'text-down'}>{move.way > 0 ? '▲' : '▼'}</span> {move.text}</> : 'No change'}</p>}
              {detail && <p className={move ? 'mt-0.5 text-xs text-white/75' : ''}>{detail}</p>}
            </div>
          </Tile>
        )
      })}
    </div>
  )
}
