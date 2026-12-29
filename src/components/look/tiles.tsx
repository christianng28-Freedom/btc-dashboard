'use client'
import { mix, strength } from '@/components/home/color'
import { Figure, Panel } from '@/components/home/ui'
import { type Line, type Point, TimeChart } from './TimeChart'

/** Tile colours. Each pairs a gradient with the light line colour that sits on it. */
export const TONES = {
  ember: { from: '#54231f', to: '#1a1a30', accent: '#ffb08a' },
  violet: { from: '#3a2b74', to: '#171a38', accent: '#c3b4ff' },
  teal: { from: '#11504f', to: '#121c34', accent: '#74e6d2' },
  navy: { from: '#233e78', to: '#121a34', accent: '#a5d0ff' },
  ocean: { from: '#103f86', to: '#0b1a40', accent: '#86c4ff' },
  gold: { from: '#5e4015', to: '#1c1a2e', accent: '#ffd07a' },
  plum: { from: '#542658', to: '#1b1838', accent: '#f5b3ea' },
  steel: { from: '#2d3757', to: '#131b30', accent: '#d5dff2' },
  rose: { from: '#5b2341', to: '#1b1730', accent: '#ffb0c8' },
} as const
export type Tone = keyof typeof TONES

export function Tile({ tone, className, children }: { tone: Tone; className?: string; children: React.ReactNode }) {
  return <Panel from={TONES[tone].from} to={TONES[tone].to} className={className}>{children}</Panel>
}

export interface Stat {
  label: string
  value: string
  detail?: string
}

/** How a query is doing, for tiles that wait on it. */
export type State = 'loading' | 'error' | 'ready'
export const stateOf = (q: { isLoading: boolean; isError: boolean; data?: unknown }): State => (q.data ? 'ready' : q.isError ? 'error' : 'loading')

/** Holds a chart's place while its figures load, or says that they did not. */
export function Waiting({ state, height }: { state: State; height: number }) {
  return state === 'error' ? (
    <p role="alert" className="flex items-center text-sm text-white/85" style={{ height }}>▲ These figures did not load. Reload the page to try again.</p>
  ) : (
    <div role="status" aria-label="Loading" className="shimmer rounded-lg" style={{ height }} />
  )
}

export function Source({ children, href }: { children: React.ReactNode; href?: string }) {
  return (
    <p className="mt-auto pt-3 text-xs text-white/65">
      Source:{' '}
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">{children}</a>
      ) : (
        children
      )}
    </p>
  )
}

/** A figure with the chart it comes from: the standard tile on every tab. */
export function ChartTile({
  tone,
  label,
  value,
  detail,
  stats = [],
  note,
  source,
  sourceHref,
  state = 'ready',
  lines,
  height = 170,
  className,
  children,
  chartLabel,
  second,
  ...chart
}: {
  tone: Tone
  label: string
  value?: string
  detail?: React.ReactNode
  /** Smaller figures beside the main one. */
  stats?: Stat[]
  note?: React.ReactNode
  source?: React.ReactNode
  sourceHref?: string
  state?: State
  lines?: Line[]
  height?: number
  className?: string
  /** Shown between the figures and the chart. */
  children?: React.ReactNode
  chartLabel?: string
  /** A second chart on the same dates, below the first. */
  second?: { label: string; lines: Line[]; format: (v: number) => string; axis?: (v: number, digits: number) => string; height?: number; log?: boolean }
} & Partial<Omit<React.ComponentProps<typeof TimeChart>, 'lines' | 'height' | 'label'>>) {
  return (
    <Tile tone={tone} className={className}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <Figure label={label} value={state === 'ready' ? value ?? 'n/a' : '…'} detail={state === 'ready' ? detail : undefined} big heading />
        {state === 'ready' && stats.length > 0 && (
          <div className="flex flex-wrap gap-x-7 gap-y-3">
            {stats.map((s) => (
              <Figure key={s.label} label={s.label} value={s.value} detail={s.detail} />
            ))}
          </div>
        )}
      </div>
      {children}
      {lines && (
        <div className="mt-4">
          {state === 'ready' ? (
            <TimeChart
              format={(v) => v.toLocaleString('en-GB', { maximumFractionDigits: 2 })}
              {...chart}
              label={chartLabel ?? label}
              height={height}
              lines={lines.map((l) => (lines.length === 1 && l.kind !== 'bars' ? { color: TONES[tone].accent, ...l } : l))}
            />
          ) : (
            <Waiting state={state} height={height} />
          )}
        </div>
      )}
      {second && state === 'ready' && (
        <div className="mt-3">
          <h3 className="mb-1 text-[13px] text-white/80">{second.label}</h3>
          <TimeChart {...second} label={second.label} span={chart.span} gutter={chart.gutter} height={second.height ?? 130} />
        </div>
      )}
      {note && <p className="mt-2 text-xs leading-relaxed text-white/75">{note}</p>}
      {source && <Source href={sourceHref}>{source}</Source>}
    </Tile>
  )
}

export const pct = (v: number, digits = 1) => {
  const text = Math.abs(v).toFixed(digits)
  return `${Number(text) === 0 ? '' : v > 0 ? '+' : '−'}${text}%`
}

/** This month's move against the market's own usual month, measured from its past year of daily prices. */
function timesUsual(move: number, history: Point[]): number {
  const daily = history.slice(-252)
  const moves = daily.slice(21).map((p, i) => Math.abs(p.value / daily[i].value - 1) * 100)
  const usual = moves.reduce((a, b) => a + b, 0) / (moves.length || 1)
  return usual ? Math.abs(move) / usual : 1
}

/** Teal for a month up, orange for a month down, and stronger the more unusual the month. */
function tint(month: number, times: number): string {
  if (Math.abs(month) < 0.05) return '#2f3f63'
  const s = strength(times)
  return month > 0 ? mix('#1b4a5f', '#00857a', s) : mix('#5b3547', '#b5481f', s)
}

/** One market: its price, its moves and its history, on a tile coloured by the past month. */
export function PriceTile({
  name,
  unit,
  price,
  moves,
  month,
  history,
  shown = history,
  format,
  extra,
  state,
  className,
}: {
  name: string
  unit: string
  price: string
  moves: Array<[label: string, change: number]>
  /** The past month's change, which sets the tile's colour. */
  month: number
  history: Point[]
  /** The part of it inside the tab's date range. */
  shown?: Point[]
  format: (v: number) => string
  extra?: React.ReactNode
  state: State
  className?: string
}) {
  if (state !== 'ready')
    return (
      <Tile tone="steel" className={className}>
        <h3 className="text-sm text-white/80">{name}</h3>
        <div className="mt-3"><Waiting state={state} height={170} /></div>
      </Tile>
    )
  const fill = tint(month, timesUsual(month, history))
  return (
    <Panel from={fill} to={mix(fill, '#0f182c', 0.78)} className={className}>
      <Figure label={name} value={price} detail={unit} big heading />
      <div className="mt-3 min-h-0">
        <TimeChart lines={[{ name, data: shown, kind: 'area', color: '#ffffff' }]} label={name} format={format} height={108} bare />
      </div>
      <dl className={`mt-3 grid gap-2 ${moves.length > 3 ? 'grid-cols-2 @min-[17rem]:grid-cols-4' : 'grid-cols-3'}`}>
        {moves.map(([k, v]) => (
          <div key={k} className="whitespace-nowrap">
            <dt className="text-xs text-white/75">{k}</dt>
            <dd className="text-[13px] font-semibold text-white tabular-nums">{pct(v)}</dd>
          </div>
        ))}
      </dl>
      {extra && <div className="mt-3 border-t border-white/12 pt-2.5 text-[13px] text-white/80">{extra}</div>}
    </Panel>
  )
}
