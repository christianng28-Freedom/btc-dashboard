import type { Series } from '@/app/api/markets/history/route'
import type { MarketRow } from './MovesTable'

/** The landscape's raw material: each market's history as evenly spaced samples. */

export const YEARS = 2
export const SAMPLES = 500
export const LAST = SAMPLES - 1
const FLOOR = 0.16 // so a market at its low is still a ridge, not a flat line

export interface Ridge<T = MarketRow> {
  row: T
  /** Heights 0–1. Set once the width is known. */
  heights: Float32Array
  /** Interpolated prices the heights come from. */
  smooth: number[]
  /** The nearest real reading to each sample. */
  dates: string[]
  values: number[]
  /** Each sample's date in months from January of firstYear, so whole numbers are the first of a month. */
  months: Float32Array
  firstYear: number
}

export function buildRidge<T = MarketRow>(row: T, series: Series, years = YEARS): Ridge<T> {
  const times = series.map(([d]) => Date.parse(d))
  const values = series.map(([, v]) => v)
  const end = times[times.length - 1]
  const start = end - years * 365.25 * 86_400_000
  const firstYear = new Date(start).getUTCFullYear()
  const blank = () => new Float32Array(SAMPLES)
  const ridge: Ridge<T> = { row, heights: blank(), smooth: [], dates: [], values: [], months: blank(), firstYear }
  let j = 0
  for (let i = 0; i < SAMPLES; i++) {
    const t = start + ((end - start) * i) / LAST
    while (j < times.length - 2 && times[j + 1] <= t) j++
    const k = Math.max(0, Math.min(1, (t - times[j]) / (times[j + 1] - times[j])))
    const near = k < 0.5 ? j : j + 1
    ridge.smooth.push(values[j] + (values[j + 1] - values[j]) * k)
    ridge.dates.push(series[near][0])
    ridge.values.push(values[near])
    const day = new Date(t)
    ridge.months[i] = (day.getUTCFullYear() - firstYear) * 12 + day.getUTCMonth() + (day.getUTCDate() - 1) / 31
  }
  return ridge
}

/** Set heights so the stretch from `from` to today fills the full range. */
export function scaleRidge({ smooth, heights }: Pick<Ridge, 'smooth' | 'heights'>, from: number) {
  const seen = smooth.slice(from)
  const low = Math.min(...seen)
  const span = Math.max(...seen) - low || 1
  smooth.forEach((value, s) => {
    heights[s] = FLOOR + (1 - FLOOR) * Math.max(0, Math.min(1, (value - low) / span))
  })
}

/** First sample of each month, for the time axis. */
export const monthStarts = ({ months, firstYear }: Pick<Ridge, 'months' | 'firstYear'>) =>
  [...months].flatMap((m, i) =>
    i && Math.floor(m) !== Math.floor(months[i - 1])
      ? [{ at: i, month: Math.floor(m) % 12, year: firstYear + Math.floor(m / 12) }]
      : [],
  )

/** A point of light in the air above the plain: decoration, there to show the camera moving. */
export interface Mote {
  x: number
  y: number
  z: number
  size: number
  last: [number, number] | null
}

/** The same scatter every time, from a small seeded generator. */
export function scatter(count: number): Mote[] {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return Array.from({ length: count }, () => ({
    x: random() * 2.8 - 1.4,
    y: 0.12 + random() * 1.5,
    z: random() * 2.2 - 0.4,
    size: 0.9 + random() ** 3 * 1.8,
    last: null,
  }))
}
