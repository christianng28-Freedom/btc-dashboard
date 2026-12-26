import type { OHLCV } from '@/lib/types'

/** Daily candles added up into weeks that start on Monday. */
export function aggregateWeekly(daily: OHLCV[]): OHLCV[] {
  const weeks = new Map<number, OHLCV>()
  for (const c of daily) {
    const day = Math.floor(c.time / 86400)
    // 1 January 1970 was a Thursday, three days after a Monday
    const start = (day - ((day + 3) % 7)) * 86400
    const w = weeks.get(start)
    if (!w) {
      weeks.set(start, { ...c, time: start })
    } else {
      w.high = Math.max(w.high, c.high)
      w.low = Math.min(w.low, c.low)
      w.close = c.close
      w.volume += c.volume
    }
  }
  return Array.from(weeks.values()).sort((a, b) => a.time - b.time)
}
