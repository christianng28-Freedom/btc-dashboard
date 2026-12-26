import type { OHLCV } from '@/lib/types'

/** How much daily moves swung over the last so many days, as a yearly percentage. */
export function volatility(candles: OHLCV[], days: number): Array<{ time: number; value: number }> {
  const moves = candles.slice(1).map((c, i) => Math.log(c.close / candles[i].close))
  let [sum, squares] = [0, 0]
  return moves.flatMap((m, i) => {
    sum += m
    squares += m * m
    if (i >= days) {
      sum -= moves[i - days]
      squares -= moves[i - days] ** 2
    }
    if (i < days - 1) return []
    const spread = Math.max(0, squares - (sum * sum) / days) / (days - 1)
    return [{ time: candles[i + 1].time, value: Math.sqrt(spread * 365) * 100 }]
  })
}

/** How far each close was below the highest one before it, in percent. */
export function drawdown(candles: OHLCV[]): Array<{ time: number; value: number }> {
  let top = 0
  return candles.map((c) => ({ time: c.time, value: (c.close / (top = Math.max(top, c.close)) - 1) * 100 }))
}

/** Growth a year over the past so many years, in percent. */
export function growthAYear(candles: OHLCV[], years: number): number | null {
  const last = candles[candles.length - 1]
  if (!last) return null
  const then = last.time - years * 365.25 * 86_400
  // A day's slack, as candles sit at midnight
  if (candles[0].time > then + 86_400) return null
  const first = candles.find((c) => c.time >= then)!
  return ((last.close / first.close) ** (1 / years) - 1) * 100
}
