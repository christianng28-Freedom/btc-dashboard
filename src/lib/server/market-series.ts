import { fetchFREDSeries } from '@/lib/api/fred'
import { fetchYahooFinanceDaily, yahooPrice } from '@/lib/api/yahoo-finance'
import { toPoints, shiftDays, type Point } from '@/lib/calc/series-stats'
import type { Instrument } from '@/lib/markets/instruments'

/**
 * The one loader for market prices. Every route that quotes a listed market
 * goes through here, so they share the same cached upstream response and show
 * the same number.
 */

const YAHOO_TTL = 300
const FRED_TTL = 3600
const TIMEOUT_MS = 10_000

interface YahooChart {
  chart: {
    result: Array<{
      meta: {
        regularMarketPrice?: number
        regularMarketTime?: number
        regularMarketChangePercent?: number
        exchangeTimezoneName?: string
        currency?: string
        longName?: string
        fiftyTwoWeekHigh?: number
        fiftyTwoWeekLow?: number
      }
      timestamp?: number[]
      indicators: { quote: Array<{ close?: (number | null)[] }> }
    }> | null
    error: { description: string } | null
  }
}

async function fetchChart(ticker: string) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=2y&interval=1d`
  const res = await fetch(url, {
    next: { revalidate: YAHOO_TTL },
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`Yahoo Finance ${ticker}: ${res.status}`)
  const json = (await res.json()) as YahooChart
  if (json.chart.error) throw new Error(`Yahoo Finance ${ticker}: ${json.chart.error.description}`)
  const result = json.chart.result?.[0]
  if (!result?.timestamp?.length) throw new Error(`Yahoo Finance ${ticker}: no data returned`)
  return { ...result, timestamp: result.timestamp }
}

/** Two years of daily closes, ending with the latest traded price. */
export async function loadYahooSeries(ticker: string): Promise<Point[]> {
  const result = await fetchChart(ticker)

  // Date each bar in the exchange's own time zone. In UTC, a Tokyo or Sydney
  // open can land on the previous calendar day.
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: result.meta.exchangeTimezoneName ?? 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const closes = result.indicators.quote[0]?.close ?? []
  const byDate = new Map<string, number>()
  result.timestamp.forEach((ts, i) => {
    const close = closes[i]
    if (close != null && isFinite(close)) byDate.set(day.format(ts * 1000), yahooPrice(close))
  })

  const { regularMarketPrice, regularMarketTime } = result.meta
  if (regularMarketPrice != null && regularMarketTime != null) {
    byDate.set(day.format(regularMarketTime * 1000), regularMarketPrice)
  }
  const points = toPoints(byDate)
  if (points.length < 2) throw new Error(`Yahoo Finance ${ticker}: too few prices`)
  return points
}

/**
 * The price 24 hours ago, for markets that never close. Yahoo's daily bar for
 * yesterday is blank for the first hours of each day (UTC), so comparing with
 * the bar before would show two days of change as one.
 */
export async function loadPrice24hAgo(ticker: string): Promise<number | null> {
  const { regularMarketPrice, regularMarketChangePercent } = (await fetchChart(ticker)).meta
  if (regularMarketPrice == null || regularMarketChangePercent == null) return null
  return regularMarketPrice / (1 + regularMarketChangePercent / 100)
}

export interface Quote {
  price: number
  /** Of the price and the 52-week range, as the exchange quotes it. */
  currency: string | null
  changePercent: number | null
  week52High: number | null
  week52Low: number | null
  name: string | null
}

export async function loadYahooQuote(ticker: string): Promise<Quote> {
  const { meta } = await fetchChart(ticker)
  if (meta.regularMarketPrice == null) throw new Error(`Yahoo Finance ${ticker}: no price`)
  return {
    price: meta.regularMarketPrice,
    currency: meta.currency ?? null,
    changePercent: meta.regularMarketChangePercent ?? null,
    week52High: meta.fiftyTwoWeekHigh ?? null,
    week52Low: meta.fiftyTwoWeekLow ?? null,
    name: meta.longName ?? null,
  }
}

/**
 * Five years of closes for charts. The most recent two years come from the
 * same response as `loadYahooSeries`, so the latest price always matches.
 */
export async function loadYahooLong(ticker: string): Promise<Point[]> {
  const [recent, older] = await Promise.all([
    loadYahooSeries(ticker),
    fetchYahooFinanceDaily(ticker, '5y', 86400).catch(() => new Map<string, number>()),
  ])
  const from = recent[0].date
  return [...toPoints(older).filter((p) => p.date < from), ...recent]
}

export async function loadInstrumentSeries(inst: Instrument): Promise<Point[]> {
  if (inst.source.provider === 'yahoo') return loadYahooSeries(inst.source.ticker)
  const start = `${shiftDays(new Date().toISOString().slice(0, 10), -760).slice(0, 7)}-01`
  const map = await fetchFREDSeries(inst.source.series, start, FRED_TTL)
  const points = toPoints(map, inst.source.scale ?? 1)
  if (points.length < 2) throw new Error(`FRED ${inst.source.series}: too few observations`)
  return points
}
