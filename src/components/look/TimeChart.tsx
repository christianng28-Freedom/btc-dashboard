'use client'
import { useId, useMemo, useState } from 'react'
import { useSize } from '@/hooks/useSize'

/**
 * The one time chart every tab uses: lines, areas, steps or bars on a single
 * axis, named at their ends, with a reading under the pointer.
 */

export interface Point {
  date: string
  value: number
}

export interface Line {
  name: string
  data: Point[]
  color?: string
  kind?: 'line' | 'area' | 'step' | 'bars'
  dashed?: boolean
  bold?: boolean
}

/** A shaded band that moves with time, such as a range around a trend. */
export interface Ribbon {
  name: string
  color: string
  data: Array<{ date: string; lo: number; hi: number }>
  opacity?: number
}

interface Props {
  lines: Line[]
  /** Bands behind the lines. They are cut to the range the lines need, unless `fit` is set. */
  ribbons?: Ribbon[]
  fit?: boolean
  /** The ribbon the latest reading is in, whose name is drawn bright. */
  inside?: string
  /** What the chart shows, for screen readers. */
  label: string
  format: (v: number) => string
  /** Axis labels, when they should be shorter than the readings. `digits` is how many decimals the gridlines need. */
  axis?: (v: number, digits: number) => string
  height?: number
  /** Levels worth knowing, drawn when they fall inside the range shown. */
  marks?: Array<{ y: number; label: string }>
  /** Coloured stretches of the value axis. */
  zones?: Array<{ from: number; to: number; label: string; color: string }>
  /** Shaded stretches of time. */
  bands?: Array<{ start: string; end: string }>
  bandLabel?: string
  events?: Array<{ date: string; label: string }>
  /** Always show zero. Bars always do. */
  zero?: boolean
  log?: boolean
  /** Cut off freak readings, such as spring 2020, so the rest can be read. The cut is marked with its value. */
  clip?: boolean
  /** Fixes the period and the left margin, so that charts stacked in one tile line up. */
  span?: [start: string, end: string]
  gutter?: number
  /** No value axis, for small charts under a figure. */
  bare?: boolean
}

/** Fixed order, checked for colour-blind readers on the dark tiles. */
export const SERIES = ['#f0a93c', '#6aabff', '#f07ba8', '#a593ff', '#45b8a6', '#e88a62'] as const
const UP = '#3fcbb7'
const DOWN = '#ff8a5c'
const DAY = 86_400_000

const time = (d: string) => Date.parse(d)

/** The last point on or before a moment. */
function lastBefore(times: number[], t: number): number {
  let [a, b] = [0, times.length]
  while (a < b) {
    const mid = (a + b) >> 1
    if (times[mid] <= t) a = mid + 1
    else b = mid
  }
  return a - 1
}

function niceTicks(lo: number, hi: number, count: number): number[] {
  const raw = (hi - lo) / Math.max(1, count)
  const power = 10 ** Math.floor(Math.log10(raw || 1))
  // Steps of 0.025 would need a third decimal
  const step = (power === 0.01 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]).map((k) => k * power).find((s) => s >= raw * 0.999) ?? raw
  const out: number[] = []
  // Rounded, because 3 × 0.1 is 0.30000000000000004
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-6; i++) out.push(Number((i * step).toPrecision(12)))
  return out
}

const decimals = (v: number) => (String(v).split('.')[1] ?? '').length

function logTicks(lo: number, hi: number, count: number): number[] {
  const all: number[] = []
  for (let p = Math.floor(Math.log10(lo)); p <= Math.ceil(Math.log10(hi)); p++) for (const k of [1, 2, 5]) all.push(k * 10 ** p)
  const inside = all.filter((v) => v >= lo && v <= hi)
  const tens = inside.filter((v) => Number.isInteger(Math.round(Math.log10(v) * 1e6) / 1e6))
  return inside.length > count + 1 && tens.length > 1 ? tens : inside
}

const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' })
const MONTH = format({ month: 'short' })
const MONTH_YEAR = format({ month: 'short', year: 'numeric' })
const DATE = format({ day: 'numeric', month: 'short', year: 'numeric' })

function timeTicks(from: number, to: number, width: number) {
  const a = new Date(from)
  const months = (to - from) / (30.44 * DAY)
  const step = [1, 2, 3, 6, 12, 24, 36, 60, 120].find((s) => (width / months) * s >= 58) ?? 120
  const out: Array<{ t: number; label: string }> = []
  const first = step >= 12 ? Math.ceil((a.getUTCFullYear() + a.getUTCMonth() / 12) / (step / 12)) * step : a.getUTCFullYear() * 12 + Math.ceil((a.getUTCMonth() + 1) / step) * step
  for (let m = first; ; m += step) {
    const t = Date.UTC(Math.floor(m / 12), m % 12, 1)
    if (t > to) break
    const d = new Date(t)
    out.push({ t, label: d.getUTCMonth() ? MONTH.format(d) : String(d.getUTCFullYear()) })
  }
  return out
}

/** Name a reading by how often the series is published. */
function periodName(t: number, gap: number): string {
  const d = new Date(t)
  if (gap > 80) return `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${d.getUTCFullYear()}`
  return (gap > 26 ? MONTH_YEAR : DATE).format(d)
}

export function TimeChart(props: Props) {
  const [ref, { width }] = useSize<HTMLDivElement>()
  return (
    <div ref={ref} style={{ minHeight: props.height ?? 180 }}>
      {width > 0 && <Plot {...props} w={width} />}
    </div>
  )
}

function Plot({ w, lines, ribbons = [], fit, inside, label, format, axis = format, height = 180, marks = [], zones = [], bands = [], bandLabel, events = [], zero, log, clip, span, gutter = 0, bare }: Props & { w: number }) {
  const [at, setAt] = useState<number | null>(null)
  const id = useId()

  const data = useMemo(() => {
    const drawn = lines
      .map((l, i) => {
        const points = l.data.filter((p) => Number.isFinite(p.value) && (!log || p.value > 0))
        const times = points.map((p) => time(p.date))
        const gap = times.length > 1 ? (times[times.length - 1] - times[0]) / (times.length - 1) / DAY : 1
        return { ...l, points, times, gap, own: l.color, color: l.color ?? (lines.length > 1 ? SERIES[i % SERIES.length] : '#ffffff') }
      })
      .filter((l) => l.points.length > 1)
    const moments = [...new Set(drawn.flatMap((l) => l.times))].sort((a, b) => a - b)
    return { drawn, moments }
  }, [lines, log])

  const { drawn, moments } = data
  if (!drawn.length) return <p className="flex items-center text-sm text-white/75" style={{ height }}>No readings for this period.</p>

  const named = drawn.length > 1
  const values = drawn.flatMap((l) => l.points.map((p) => p.value))
  if (fit) for (const r of ribbons) for (const p of r.data) values.push(...[p.lo, p.hi].filter((v) => Number.isFinite(v) && (!log || v > 0)))
  let [lo, hi] = [values.reduce((a, b) => Math.min(a, b)), values.reduce((a, b) => Math.max(a, b))]
  const bars = drawn.some((l) => l.kind === 'bars')
  if (zero || bars) [lo, hi] = [Math.min(0, lo), Math.max(0, hi)]
  let cut = false
  if (clip && !log) {
    const sorted = [...values].sort((a, b) => a - b)
    const share = (q: number) => sorted[Math.floor(q * (sorted.length - 1))]
    const [low, high] = [share(0.07), share(0.93)]
    const [least, most] = [low - (high - low) * 0.6, high + (high - low) * 0.6]
    if (hi - lo > 2 * (most - least)) {
      cut = true
      ;[lo, hi] = [Math.max(lo, least), Math.min(hi, most)]
      if (zero || bars) [lo, hi] = [Math.min(0, lo), Math.max(0, hi)]
    }
  }
  const room = (hi - lo || Math.abs(hi) || 1) * 0.07
  if (log) [lo, hi] = [lo / 1.08, hi * 1.08]
  else [lo, hi] = [lo < 0 || (!bars && !(zero && lo === 0)) ? lo - room : lo, hi > 0 || !bars ? hi + room : hi]
  const ticks = log ? logTicks(lo, hi, height / 45) : niceTicks(lo, hi, Math.max(3, Math.round(height / 44)))
  const digits = Math.max(0, ...ticks.map(decimals))
  const LEFT = bare ? 0 : Math.max(gutter, ...ticks.map((t) => axis(t, digits).length * 7.4 + 12))
  const latest = (l: (typeof drawn)[number]) => format(l.points[l.points.length - 1].value)
  const beside = Math.max(...drawn.map((l) => l.name.length + latest(l).length)) * 7.1 + 42
  // Too little room for names beside the lines: they go above instead
  const narrow = w < 480 || beside > w * 0.27
  // Bands are named beside the chart when there is room, and otherwise in a row above
  const bandNames = ribbons.length && ribbons.length < 7 && !named && w >= 640 ? Math.max(...ribbons.map((r) => r.name.length)) * 7 + 26 : 0
  const RIGHT = named && !narrow ? beside : bandNames || 9
  const [TOP, FOOT] = [8, 24]
  const plot = Math.max(1, w - LEFT - RIGHT)
  const [t0, t1] = span ? span.map(time) : [moments[0], moments[moments.length - 1]]
  const x = (t: number) => LEFT + ((t - t0) / (t1 - t0 || 1)) * plot
  const scale = (v: number) => (log ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo))
  const y = (v: number) => TOP + (1 - scale(v)) * (height - TOP - FOOT)
  const base = height - FOOT
  const ground = !log && lo < 0 && hi > 0 ? y(0) : base
  const held = (v: number) => Math.max(TOP, Math.min(base, v > lo ? y(Math.min(v, hi)) : base))
  const shapes = ribbons.map((r) => {
    const shown = r.data.filter((p) => time(p.date) >= t0 && time(p.date) <= t1)
    const edge = (list: typeof shown, key: 'lo' | 'hi') => list.map((p) => `${x(time(p.date)).toFixed(1)} ${held(p[key]).toFixed(1)}`).join('L')
    const last = shown[shown.length - 1]
    return { ...r, d: last ? `M${edge(shown, 'hi')}L${edge([...shown].reverse(), 'lo')}Z` : '', top: last ? held(last.hi) : 0, foot: last ? held(last.lo) : 0 }
  }).filter((r) => r.d)

  /** Keep each pixel column's high and low, so spikes survive on long daily series. */
  const trace = ({ points, times, kind }: (typeof drawn)[number]) => {
    let kept = points.map((p, i) => [times[i], p.value] as const)
    if (kept.length > plot * 2) {
      const columns = new Map<number, (typeof kept)[number][]>()
      for (const p of kept) {
        const c = Math.floor(x(p[0]))
        const had = columns.get(c)
        if (!had) columns.set(c, [p, p])
        else if (p[1] < had[0][1]) had[0] = p
        else if (p[1] > had[1][1]) had[1] = p
      }
      kept = [...columns.values()].flatMap((pair) => pair.sort((a, b) => a[0] - b[0]))
    }
    return kept.map(([t, v], i) => `${i ? (kind === 'step' ? `H${x(t).toFixed(1)}V${y(v).toFixed(1)}` : `L${x(t).toFixed(1)} ${y(v).toFixed(1)}`) : `M${x(t).toFixed(1)} ${y(v).toFixed(1)}`}`).join('')
  }

  // Names beside the line ends, nudged apart
  const ends = drawn.map((l) => ({ l, at: y(l.points[l.points.length - 1].value) })).sort((a, b) => a.at - b.at)
  const spots = ends.map((e) => e.at)
  for (let i = 1; i < spots.length; i++) spots[i] = Math.max(spots[i], spots[i - 1] + 17)
  for (let i = spots.length - 1, floor = base - 2; i >= 0; i--, floor -= 17) spots[i] = Math.min(spots[i], floor)

  // The largest reading cut off at each edge
  const lost = !cut
    ? []
    : [1, -1].flatMap((side) => {
        const worst = drawn.flatMap((l) => l.points.map((p, i) => ({ v: p.value, t: l.times[i] }))).reduce((a, b) => (b.v * side > a.v * side ? b : a))
        return (side > 0 ? worst.v > hi : worst.v < lo) ? [{ ...worst, side }] : []
      })

  /** Where a level's name sits furthest from the lines: left, middle or right, above or below. */
  const place = (level: number, text: string) => {
    const wide = text.length * 6.6
    const clear = (s: { x: number; dy: number }) => {
      const middle = y(level) + s.dy - 4
      if (middle < TOP || middle > base - 4) return -1
      let nearest = 60
      for (const l of drawn)
        for (let i = 0; i < l.points.length; i++) {
          const px = x(l.times[i])
          if (px < s.x - 6 || px > s.x + wide + 6) continue
          const py = y(l.points[i].value)
          const inBar = l.kind === 'bars' && middle > Math.min(py, ground) && middle < Math.max(py, ground)
          nearest = Math.min(nearest, inBar ? 0 : Math.abs(py - middle))
        }
      return nearest
    }
    return [0, 0.5, 1]
      .flatMap((k) => [-6, 15].map((dy) => ({ x: LEFT + 6 + k * Math.max(0, plot - wide - 12), dy })))
      .map((s) => ({ ...s, clear: clear(s) }))
      .reduce((a, b) => (b.clear > a.clear + 2 ? b : a))
  }

  const finest = Math.min(...drawn.map((l) => l.gap))
  const move = (e: React.PointerEvent) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    const t = t0 + ((px - LEFT) / plot) * (t1 - t0)
    const i = Math.max(0, lastBefore(moments, t))
    setAt(i < moments.length - 1 && moments[i + 1] - t < t - moments[i] ? i + 1 : i)
  }
  const moment = at != null && at < moments.length ? moments[at] : null
  const readings =
    moment == null
      ? []
      : drawn.flatMap((l) => {
          const i = lastBefore(l.times, moment)
          return i < 0 || moment - l.times[i] > l.gap * DAY * 1.8 ? [] : [{ l, value: l.points[i].value }]
        })

  return (
    <div>
      {named && narrow && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-white/85">
          {drawn.map((l) => (
            <li key={l.name} className="flex items-center gap-1.5">
              <span aria-hidden className="h-0.5 w-3.5 rounded-full" style={{ background: l.color }} />
              {l.name} <span className="font-semibold text-white">{latest(l)}</span>
            </li>
          ))}
        </ul>
      )}
      {ribbons.length > 0 && !bandNames && (
        <ul className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-white/80">
          {ribbons.map((r) => (
            <li key={r.name} className={`flex items-center gap-1.5 ${inside === r.name ? 'font-semibold text-white' : ''}`}>
              <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: r.color, opacity: Math.min(1, (r.opacity ?? 0.5) + 0.25) }} />
              {r.name}
            </li>
          ))}
        </ul>
      )}
      <div className="relative touch-pan-y" style={{ height }} onPointerDown={move} onPointerMove={move} onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}>
        <svg width={w} height={height} className="scrub-wipe absolute inset-0 block overflow-visible" role="img" aria-label={`${label}. ${drawn.map((l) => `${l.name}: latest ${latest(l)}`).join('. ')}.`}>
          {cut && <clipPath id={`${id}plot`}><rect x={LEFT} y={TOP} width={plot + 9} height={base - TOP} /></clipPath>}
          {zones.map((z) => {
            const [top, foot] = [y(Math.min(hi, z.to)), y(Math.max(lo, z.from))]
            return foot - top < 1 ? null : (
              <g key={z.label}>
                <rect x={LEFT} y={top} width={plot} height={foot - top} fill={z.color} opacity="0.16" />
                {foot - top > 16 && <text x={LEFT + 6} y={top + 14} className="fill-white/85 text-xs" stroke="#0c1424" strokeOpacity="0.5" strokeWidth="3" strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{z.label}</text>}
              </g>
            )
          })}
          {shapes.map((r) => (
            <g key={r.name}>
              <path d={r.d} fill={r.color} opacity={r.opacity ?? 0.5} />
              {bandNames > 0 && r.foot - r.top > 11 && (
                <text x={LEFT + plot + 12} y={(r.top + r.foot) / 2 + 4} className={inside === r.name ? 'fill-white text-[13px] font-semibold' : 'fill-white/75 text-xs'}>{r.name}</text>
              )}
            </g>
          ))}
          {bands.map((b) => {
            const [from, to] = [Math.max(t0, time(b.start)), Math.min(t1, time(b.end))]
            if (to <= from) return null
            const wide = x(to) - x(from) > 64
            return (
              <g key={b.start}>
                <rect x={x(from)} y={TOP} width={Math.max(2, x(to) - x(from))} height={base - TOP} fill="#fff" opacity="0.09" />
                {bandLabel && wide && <text x={x(from) + 5} y={TOP + 13} className="fill-white/65 text-xs">{bandLabel}</text>}
              </g>
            )
          })}
          {!bare && ticks.map((t) => (
            <g key={t}>
              <line x1={LEFT} x2={LEFT + plot} y1={y(t)} y2={y(t)} stroke="#fff" strokeOpacity={t === 0 && lo < 0 ? 0.42 : 0.1} />
              <text x={LEFT - 8} y={y(t) + 4} textAnchor="end" className="fill-white/65 text-xs tabular-nums">{axis(t, digits)}</text>
            </g>
          ))}
          {timeTicks(t0, t1, plot).map(({ t, label: name }) => (
            <text key={t} x={x(t)} y={height - 5} textAnchor={x(t) - LEFT < 14 ? 'start' : x(t) > w - 18 ? 'end' : 'middle'} className="fill-white/65 text-xs">{name}</text>
          ))}
          {events.filter((e) => time(e.date) > t0 && time(e.date) < t1).map((e) => {
            const left = x(time(e.date)) < LEFT + plot * 0.7
            return (
              <g key={e.date}>
                <line x1={x(time(e.date))} x2={x(time(e.date))} y1={TOP} y2={base} stroke="#fff" strokeOpacity="0.45" strokeDasharray="3 4" />
                <text x={x(time(e.date)) + (left ? 6 : -6)} y={TOP + 12} textAnchor={left ? 'start' : 'end'} className="fill-white/80 text-xs">{e.label}</text>
              </g>
            )
          })}
          {drawn.map((l, i) => {
            if (l.kind === 'bars') {
              const thick = Math.max(1, Math.min(14, (plot / l.points.length) * 0.72))
              return l.points.map((p, k) => (
                <rect
                  key={p.date}
                  x={Math.min(LEFT + plot, x(l.times[k]) + thick / 2) - thick}
                  y={Math.max(TOP, Math.min(ground, y(p.value)))}
                  width={thick}
                  height={Math.max(1, Math.abs(Math.max(TOP, Math.min(base, y(p.value))) - ground))}
                  rx={thick > 5 ? 2 : 0}
                  fill={l.own ?? (p.value >= 0 ? UP : DOWN)}
                  opacity={moment == null || moment === l.times[k] ? 1 : 0.55}
                />
              ))
            }
            const d = trace(l)
            const [first, last] = [x(l.times[0]), x(l.times[l.times.length - 1])]
            return (
              <g key={l.name} clipPath={cut ? `url(#${id}plot)` : undefined}>
                {l.kind === 'area' && (
                  <>
                    <linearGradient id={`${id}${i}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={TOP} y2={base}>
                      <stop offset="0" stopColor={l.color} stopOpacity="0.5" />
                      <stop offset="1" stopColor={l.color} stopOpacity="0.02" />
                    </linearGradient>
                    <path d={`${d}L${last} ${ground}L${first} ${ground}Z`} fill={`url(#${id}${i})`} />
                  </>
                )}
                <path d={d} fill="none" stroke={l.color} strokeWidth={l.bold ? 3 : 2} strokeDasharray={l.dashed ? '5 4' : undefined} strokeLinejoin="round" strokeLinecap="round" />
                <circle cx={last} cy={y(l.points[l.points.length - 1].value)} r={l.bold ? 5 : 4} fill={l.color} />
              </g>
            )
          })}
          {lost.map((c) => {
            const late = x(c.t) > LEFT + plot * 0.6
            return (
              <text key={c.side} x={x(c.t) + (late ? -10 : 10)} y={c.side > 0 ? TOP + 10 : base - 5} textAnchor={late ? 'end' : 'start'} className="fill-white text-xs font-semibold" stroke="#0c1424" strokeOpacity="0.6" strokeWidth="3" strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
                {format(c.v)}
              </text>
            )
          })}
          {marks.filter((m) => m.y > lo && m.y < hi).map((m) => {
            const spot = place(m.y, m.label)
            return (
              <g key={m.label}>
                <line x1={LEFT} x2={LEFT + plot} y1={y(m.y)} y2={y(m.y)} stroke="#fff" strokeOpacity="0.65" strokeDasharray="2 5" />
                <text x={spot.x} y={y(m.y) + spot.dy} className="fill-white text-xs" stroke="#0c1424" strokeOpacity="0.6" strokeWidth="3" strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{m.label}</text>
              </g>
            )
          })}
          {named && !narrow && ends.map(({ l }, i) => (
            <g key={l.name}>
              <line x1={LEFT + plot + 13} x2={LEFT + plot + 23} y1={spots[i]} y2={spots[i]} stroke={l.color} strokeWidth="3" strokeLinecap="round" />
              <text x={LEFT + plot + 30} y={spots[i] + 4} className="fill-white/85 text-[13px]">
                {l.name} <tspan className="fill-white font-semibold">{latest(l)}</tspan>
              </text>
            </g>
          ))}
          {moment != null && (
            <>
              <line x1={x(moment)} x2={x(moment)} y1={TOP} y2={base} stroke="#fff" strokeOpacity="0.55" />
              {readings.map(({ l, value }) => l.kind !== 'bars' && <circle key={l.name} cx={x(moment)} cy={y(value)} r="4.5" fill={l.color} stroke="#0c1424" strokeWidth="1.5" />)}
            </>
          )}
        </svg>
        {moment != null && readings.length > 0 && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-y-1/3 rounded-lg bg-white px-3 py-1.5 text-sm leading-tight whitespace-nowrap text-[#0c1424] shadow-lg"
            // Beside the pointer, on whichever side has room
            style={x(moment) < w / 2 ? { left: x(moment) + 12 } : { right: w - x(moment) + 12 }}
          >
            <div className="font-semibold">{periodName(moment, finest)}</div>
            {readings.map(({ l, value }) => (
              <div key={l.name} className="flex items-center gap-1.5 tabular-nums">
                {named && <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: l.color === '#ffffff' ? '#0c1424' : l.color }} />}
                {named && `${l.name} `}{format(value)}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
