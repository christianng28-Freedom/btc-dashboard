import type { SceneRidge } from './TabScene'
import type { Point } from './TimeChart'

/** Small helpers for the dated series behind every tab. */

const DAY = 86_400_000

/** The date a number of years ago, as YYYY-MM-DD. */
export function yearsAgo(years: number): string {
  const d = new Date()
  d.setUTCMonth(d.getUTCMonth() - Math.round(years * 12))
  return d.toISOString().slice(0, 10)
}

export const since = (data: Point[] | undefined, date: string): Point[] => (data ?? []).filter((p) => p.date >= date)

export const latest = (data: Point[] | undefined): Point | undefined => data?.[data.length - 1]

/** The reading in force a number of days before the last one. */
export function daysBefore(data: Point[] | undefined, days: number): Point | undefined {
  const last = latest(data)
  if (!data || !last) return undefined
  const date = new Date(Date.parse(last.date) - days * DAY).toISOString().slice(0, 10)
  for (let i = data.length - 1; i >= 0; i--) if (data[i].date <= date) return data[i]
  return undefined
}

/** How far a series has moved over its last so many days, in its own units. */
export function moveOver(data: Point[] | undefined, days: number): number | null {
  const [now, then] = [latest(data), daysBefore(data, days)]
  return now && then ? now.value - then.value : null
}

/** One series as a ridge in a tab's landscape, coloured by its move over so many days. */
export function ridge(name: string, data: Point[] | undefined, format: (v: number) => string, days: number, from = ''): SceneRidge {
  const shown = since(data, from)
  const last = latest(shown)
  return { name, value: last ? format(last.value) : 'n/a', change: moveOver(data, days), series: shown.map((p) => [p.date, p.value]) }
}

/** Every value as a percentage of the first, for comparing series on one axis. */
export function indexed(data: Point[]): Point[] {
  const base = data[0]?.value
  return base ? data.map((p) => ({ date: p.date, value: (p.value / base) * 100 })) : []
}

const days = new Map<number, string>()

/** The date of a candle, whose time is in seconds. Remembered, as a tab dates the same 4,000 candles for every line it draws. */
export function candleDate(time: number): string {
  let date = days.get(time)
  if (!date) days.set(time, (date = new Date(time * 1000).toISOString().slice(0, 10)))
  return date
}

/** Any figure on daily candles as dated points. */
export const dated = <T extends { time: number }>(rows: T[], value: (row: T) => number): Point[] => rows.map((r) => ({ date: candleDate(r.time), value: value(r) }))

/** Every nth row, always keeping the last, for shapes that need no daily detail. */
export const every = <T>(rows: T[], n: number): T[] => rows.filter((_, i) => (rows.length - 1 - i) % n === 0)

export const dollars = (v: number) => `$${v.toLocaleString('en-US', { maximumFractionDigits: v < 100 ? 2 : 0 })}`

/** $50k, $1.2m, $3.5bn, $1tn. */
export const shortDollars = (v: number) => brief(v, 1)

/** The same for chart axes, where a gridline at $1.25m must not read $1.3m. */
export const axisDollars = (v: number) => brief(v, 2)

function brief(v: number, digits: number): string {
  const [size, unit] = v >= 1e12 ? [1e12, 'tn'] : v >= 1e9 ? [1e9, 'bn'] : v >= 1e6 ? [1e6, 'm'] : v >= 1e3 ? [1e3, 'k'] : [1, '']
  const n = v / size
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: digits === 1 && n >= 100 ? 0 : digits })}${unit}`
}
