import type { OHLCV } from '@/lib/types'

export interface BollingerPoint {
  time: number
  upper: number
  middle: number
  lower: number
  bandwidth: number
  percentB: number
  squeeze: boolean
}

/**
 * Bollinger Bands(20, 2)
 * Includes %B, bandwidth, and squeeze detection (bandwidth < 120-period low of bandwidth)
 */
export function calcBollinger(
  data: OHLCV[],
  period = 20,
  stdDevMult = 2,
  squeezeLookback = 120
): BollingerPoint[] {
  if (data.length < period) return []

  const closes = data.map((c) => c.close)
  const result: BollingerPoint[] = []
  const bandwidths: number[] = []

  for (let i = period - 1; i < data.length; i++) {
    let sum = 0
    for (let k = i - period + 1; k <= i; k++) sum += closes[k]
    const mean = sum / period
    let squares = 0
    for (let k = i - period + 1; k <= i; k++) squares += (closes[k] - mean) ** 2
    const variance = squares / period
    const std = Math.sqrt(variance)

    const upper = mean + stdDevMult * std
    const lower = mean - stdDevMult * std
    const bandwidth = (upper - lower) / mean
    const percentB = (closes[i] - lower) / (upper - lower)

    bandwidths.push(bandwidth)

    // Squeeze: bandwidth is below its lowest value in the last `squeezeLookback` candles
    let squeeze = false
    if (bandwidths.length >= squeezeLookback) {
      let minBW = Infinity
      for (let k = bandwidths.length - squeezeLookback; k < bandwidths.length - 1; k++) minBW = Math.min(minBW, bandwidths[k]) // exclude current point
      squeeze = bandwidth <= minBW
    }

    result.push({
      time: data[i].time,
      upper,
      middle: mean,
      lower,
      bandwidth,
      percentB,
      squeeze,
    })
  }

  return result
}
