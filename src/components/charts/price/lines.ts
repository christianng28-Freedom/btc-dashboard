import { calcBollinger } from '@/lib/calc/bollinger'
import { calcEMA } from '@/lib/calc/ema'
import { calcMACD } from '@/lib/calc/macd'
import { calcRSI } from '@/lib/calc/rsi'
import { calcSMA } from '@/lib/calc/sma'
import { calcStochRSI } from '@/lib/calc/stochastic-rsi'
import type { OHLCV, TimeInterval } from '@/lib/types'

/** The averages that can be drawn over the price, and the studies under it. */

export interface Average { key: string; kind: 'SMA' | 'EMA'; length: number; color: string }

export const AVERAGES: Average[] = [
  { key: 'sma20', kind: 'SMA', length: 20, color: '#a593ff' },
  { key: 'sma50', kind: 'SMA', length: 50, color: '#8fd0ff' },
  { key: 'sma100', kind: 'SMA', length: 100, color: '#e8d98a' },
  { key: 'sma200', kind: 'SMA', length: 200, color: '#ffffff' },
  { key: 'sma365', kind: 'SMA', length: 365, color: '#d59bff' },
  { key: 'ema21', kind: 'EMA', length: 21, color: '#6aabff' },
  { key: 'ema55', kind: 'EMA', length: 55, color: '#f0c13c' },
  { key: 'ema200', kind: 'EMA', length: 200, color: '#f07ba8' },
]
export const BANDS = 'bands'
export const USUAL = ['sma50', 'sma200']
const KEYS = new Set([...AVERAGES.map((a) => a.key), BANDS])
export const parseLines = (raw: unknown): string[] | null => (Array.isArray(raw) ? raw.filter((k): k is string => KEYS.has(k)) : null)

export const UNIT: Record<TimeInterval, string> = { '1h': 'hour', '4h': '4-hour candle', '1d': 'day', '1w': 'week' }

/** One value per candle, NaN where there is none yet, so a position means the same candle in every list. */
export type Values = number[]
const align = <T extends { time: number }>(rows: T[], count: number, value: (row: T) => number): Values => {
  const gap = count - rows.length
  return Array.from({ length: count }, (_, i) => (i < gap ? NaN : value(rows[i - gap])))
}

export const average = (candles: OHLCV[], { kind, length }: Average): Values =>
  align((kind === 'SMA' ? calcSMA : calcEMA)(candles, length), candles.length, (d) => d.value)

export function bands(candles: OHLCV[]) {
  const rows = calcBollinger(candles)
  return { upper: align(rows, candles.length, (d) => d.upper), lower: align(rows, candles.length, (d) => d.lower) }
}

export interface Cross { at: number; golden: boolean }

/** Where the 50 average passes the 200: up is a golden cross, down a death cross. */
export function crosses(fast: Values, slow: Values): Cross[] {
  const out: Cross[] = []
  for (let i = 1; i < fast.length; i++) {
    const [before, now] = [fast[i - 1] - slow[i - 1], fast[i] - slow[i]]
    if (before <= 0 && now > 0) out.push({ at: i, golden: true })
    else if (before >= 0 && now < 0) out.push({ at: i, golden: false })
  }
  return out
}

export const STUDIES = ['RSI', 'MACD', 'Stoch RSI', 'None'] as const
export type StudyName = (typeof STUDIES)[number]
export const parseStudy = (raw: unknown): StudyName | null => STUDIES.find((s) => s === raw) ?? null

export interface Study {
  title: string
  lines: { name: string; color: string; values: Values }[]
  /** Rising and falling bars from zero. */
  bars?: Values
  /** Levels past which a reading is stretched. */
  zone?: { high: number; low: number }
  format: (v: number) => string
}

export function study(name: StudyName, candles: OHLCV[]): Study | null {
  const n = candles.length
  if (name === 'RSI') {
    return { title: 'RSI (14)', lines: [{ name: 'RSI', color: '#c3b4ff', values: align(calcRSI(candles), n, (d) => d.value) }], zone: { high: 70, low: 30 }, format: (v) => v.toFixed(1) }
  }
  if (name === 'Stoch RSI') {
    const rows = calcStochRSI(candles)
    return {
      title: 'Stochastic RSI (14, 14, 3, 3)',
      lines: [{ name: '%K', color: '#8fd0ff', values: align(rows, n, (d) => d.k) }, { name: '%D', color: '#f0c13c', values: align(rows, n, (d) => d.d) }],
      zone: { high: 80, low: 20 },
      format: (v) => v.toFixed(1),
    }
  }
  if (name === 'MACD') {
    const rows = calcMACD(candles)
    return {
      title: 'MACD (12, 26, 9)',
      lines: [{ name: 'MACD', color: '#8fd0ff', values: align(rows, n, (d) => d.macd) }, { name: 'Signal', color: '#f0c13c', values: align(rows, n, (d) => d.signal) }],
      bars: align(rows, n, (d) => d.histogram),
      format: (v) => `${v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 0 })}`,
    }
  }
  return null
}
