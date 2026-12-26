/**
 * Date-based statistics for time series.
 *
 * Every comparison here looks values up by calendar date, never by counting
 * rows. Series have gaps (holidays, thinned charts, and the US CPI for October
 * 2025, which was never published), so "12 rows back" is not "a year ago".
 *
 * All functions expect points sorted oldest first.
 */

export interface Point {
  date: string // YYYY-MM-DD
  value: number
}

/** How a move is measured: percent for prices, plain difference for yields and spreads. */
export type MoveMode = 'pct' | 'diff'

export function shiftDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Every reading of the past year and one a week before that, so long charts stay quick to load. */
export function thin(points: Point[]): Point[] {
  const last = points[points.length - 1]
  if (!last) return points
  const from = shiftDays(last.date, -366)
  const older = points.filter((p) => p.date < from)
  return [...older.filter((_, i) => (older.length - 1 - i) % 5 === 0), ...points.slice(older.length)]
}

/** Shift a first-of-month date by whole months. */
export function shiftMonths(date: string, months: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + months)
  return d.toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

/** Latest point dated on or before `date`, or null when the series starts later. */
export function lastOnOrBefore(points: Point[], date: string): Point | null {
  let lo = 0
  let hi = points.length - 1
  let found: Point | null = null
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (points[mid].date <= date) {
      found = points[mid]
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return found
}

export function move(from: number, to: number, mode: MoveMode): number {
  return mode === 'pct' ? ((to - from) / Math.abs(from)) * 100 : to - from
}

/**
 * The value `days` before `date`. Returns null when the nearest earlier point
 * is so old that calling it "a week ago" would be wrong.
 */
export function baseline(points: Point[], date: string, days: number, slackDays = 6): Point | null {
  const target = shiftDays(date, -days)
  const p = lastOnOrBefore(points, target)
  if (!p || daysBetween(p.date, target) > slackDays) return null
  return p
}

/**
 * The average size of a `days`-long move over the past year, ignoring
 * direction. The current window is left out so a big move this week does not
 * hide itself by raising its own yardstick.
 */
export function usualMove(points: Point[], days: number, mode: MoveMode, lookbackDays = 365): number | null {
  const last = points[points.length - 1]
  if (!last) return null
  const from = shiftDays(last.date, -lookbackDays)
  const until = shiftDays(last.date, -days)
  let sum = 0
  let n = 0
  for (const p of points) {
    if (p.date < from || p.date > until) continue
    const base = baseline(points, p.date, days)
    if (!base) continue
    sum += Math.abs(move(base.value, p.value, mode))
    n++
  }
  return n >= 30 ? sum / n : null
}

export interface RangePosition {
  low: number
  high: number
  lowDate: string
  highDate: string
  /** 0 at the low of the period, 100 at the high. */
  position: number
}

/** Where the latest value sits between the low and high of the past `days`. */
export function rangePosition(points: Point[], days = 365): RangePosition | null {
  const last = points[points.length - 1]
  if (!last) return null
  const from = shiftDays(last.date, -days)
  let low: Point | null = null
  let high: Point | null = null
  for (const p of points) {
    if (p.date < from) continue
    if (!low || p.value < low.value) low = p
    if (!high || p.value > high.value) high = p
  }
  if (!low || !high) return null
  return {
    low: low.value,
    high: high.value,
    lowDate: low.date,
    highDate: high.date,
    position: high.value === low.value ? 50 : ((last.value - low.value) / (high.value - low.value)) * 100,
  }
}

/**
 * Year-on-year percent change for a monthly series, matched on the same month
 * one year earlier. Months whose prior-year figure is missing are left out.
 */
export function yoySeries(points: Point[]): Point[] {
  const byDate = new Map(points.map((p) => [p.date, p.value]))
  const out: Point[] = []
  for (const p of points) {
    const prior = byDate.get(shiftMonths(p.date, -12))
    if (prior != null && prior !== 0) out.push({ date: p.date, value: move(prior, p.value, 'pct') })
  }
  return out
}

/**
 * Latest year-on-year reading from observations in any order. Steps back to an
 * earlier month when the newest one has no figure for the same month last year.
 */
export function latestYoY(points: Point[]): Point | null {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date))
  const all = yoySeries(sorted)
  return all[all.length - 1] ?? null
}

/** The figure for exactly `months` earlier, or undefined if it was not published. */
export function monthsBack(points: Point[], date: string, months: number): Point | undefined {
  const target = shiftMonths(date, -months)
  return points.find((p) => p.date === target)
}

/** Change in a monthly series over roughly the last `months`, stepping past missing months. */
export function monthsTrend(points: Point[], months = 3): { from: Point; to: Point; change: number } | null {
  const to = points[points.length - 1]
  if (!to) return null
  const from = lastOnOrBefore(points, shiftMonths(to.date, -months))
  if (!from) return null
  return { from, to, change: to.value - from.value }
}

/** Convert the Map returned by the fetch helpers to sorted points. */
export function toPoints(map: Map<string, number>, scale = 1): Point[] {
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value]) => ({ date, value: value * scale }))
}
