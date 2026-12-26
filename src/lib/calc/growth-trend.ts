import type { OHLCV } from '@/lib/types'

/** Bitcoin's market value against a power law of its age: a straight line on log-log axes. */

const GENESIS = 1231006505 // the first block, 3 January 2009
const END = 1830297600 // the curve runs on to 1 January 2028
const age = (unix: number) => Math.max(1, (unix - GENESIS) / 86400)

/** Bitcoin mined by a date, from the schedule of ten-minute blocks and halvings. */
function supplyAt(unix: number): number {
  let [left, reward, mined] = [Math.max(0, (unix - GENESIS) / 600), 50, 0]
  while (left > 0 && reward > 1e-8) {
    const blocks = Math.min(left, 210_000)
    mined += blocks * reward
    left -= blocks
    reward /= 2
  }
  return Math.min(mined, 21_000_000)
}

export function fitGrowth(candles: OHLCV[]) {
  const days = candles.filter((c) => c.close > 0).map((c) => ({ time: c.time, value: c.close * supplyAt(c.time) }))
  const [xs, ys] = [days.map((d) => Math.log10(age(d.time))), days.map((d) => Math.log10(d.value))]
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
  const [mx, my] = [mean(xs), mean(ys)]
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0)
  const level = my - slope * mx
  const trend = (unix: number) => 10 ** (slope * Math.log10(age(unix)) + level)
  const sigma = Math.sqrt(mean(xs.map((x, i) => (ys[i] - slope * x - level) ** 2)))
  const [from, steps] = [days[0].time, 220]
  return {
    points: days.map((d) => ({ ...d, trend: trend(d.time) })),
    line: Array.from({ length: steps + 1 }, (_, i) => {
      const time = Math.round(from + ((END - from) * i) / steps)
      return { time, value: trend(time) }
    }),
    /** The usual distance from the line, in powers of ten. */
    sigma,
  }
}
