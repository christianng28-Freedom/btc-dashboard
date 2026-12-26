import { shiftMonths } from '@/lib/calc/series-stats'
import type { OHLCV, TimeInterval } from '@/lib/types'
import { candleDate } from '@/components/look/series'

/** The candles in view, as positions in the list. Either end can fall between two. */
export interface Window { from: number; to: number }

/** Candles shown before anybody picks a range. */
const OPENING: Record<TimeInterval, number> = { '1h': 168, '4h': 180, '1d': 365, '1w': 157 }
const FEWEST = 12

/** Room to the right of the last candle. */
const spare = (width: number) => Math.max(1, width * 0.025)

/** Keeps a window on the data, and wide enough to read. */
export function fit({ from, to }: Window, count: number): Window {
  const most = count + spare(count)
  const width = Math.min(most, Math.max(FEWEST, to - from))
  const last = count - 1 + spare(width)
  const end = Math.min(last, Math.max(width - 0.5, to))
  return { from: end - width, to: end }
}

/** The last so many years, opening with the reading in force on that date, as the key figures do. */
export function lastYears(candles: OHLCV[], years: number): Window {
  const from = shiftMonths(candleDate(candles[candles.length - 1].time), -Math.round(years * 12))
  const first = Math.max(0, candles.findIndex((c) => candleDate(c.time) > from) - 1)
  const width = candles.length - first
  return { from: first - 0.5, to: candles.length - 1 + spare(width) }
}

export const opening = (candles: OHLCV[], interval: TimeInterval): Window =>
  fit({ from: candles.length - OPENING[interval] - 0.5, to: candles.length - 1 + spare(OPENING[interval]) }, candles.length)

/** The same dates on candles of another size. */
export function sameDates(before: OHLCV[], window: Window, after: OHLCV[]): Window {
  const [a, b] = ends(window, before.length)
  const at = (time: number) => {
    const i = after.findIndex((c) => c.time > time)
    return i < 0 ? after.length - 1 : Math.max(0, i - 1)
  }
  const [from, to] = [at(before[a].time), at(before[b].time)]
  return fit({ from: from - 0.5, to: b === before.length - 1 ? to + spare(to - from) : to + 0.5 }, after.length)
}

/** The first and last whole candle in view. */
export function ends({ from, to }: Window, count: number): [number, number] {
  const last = count - 1
  return [Math.min(last, Math.max(0, Math.ceil(from))), Math.max(0, Math.min(last, Math.floor(to)))]
}
