import { NextResponse } from 'next/server'
import { fetchFREDSeries } from '@/lib/api/fred'
import { thin } from '@/lib/calc/series-stats'
import { loadYahooLong } from '@/lib/server/market-series'
import { fetchKlines } from '@/lib/api/binance'
import type { ForexPair } from '@/lib/types'

export type DataPoint = { date: string; value: number }

export interface ForexData {
  dxy: {
    latest: number
    history: DataPoint[]
    ma200: number | null
    lastUpdated: string
  }
  pairs: {
    eurusd: ForexPair
    usdjpy: ForexPair
    gbpusd: ForexPair
    audusd: ForexPair
  }
  btcHistory: DataPoint[]
}

// ── helpers ────────────────────────────────────────────────────────────────

function mapToSorted(map: Map<string, number>): DataPoint[] {
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value]) => ({ date, value }))
}

function findFloor(sorted: DataPoint[], targetDate: string): number | null {
  const pts = sorted.filter((p) => p.date <= targetDate)
  return pts.length > 0 ? pts[pts.length - 1].value : null
}

function sma(arr: number[], period: number): number | null {
  if (arr.length < period) return null
  const slice = arr.slice(-period)
  return slice.reduce((a, b) => a + b, 0) / period
}

function buildForexPair(
  sorted: DataPoint[],
  pair: string,
  base: string,
  quote: string,
): ForexPair {
  if (sorted.length === 0) {
    return { pair, base, quote, rate: 0, change1d: 0, change1m: 0, change1y: 0, history: [], lastUpdated: '' }
  }
  const latest = sorted[sorted.length - 1]
  const rate = latest.value
  const d = new Date(latest.date)

  const d1m = new Date(d); d1m.setDate(d1m.getDate() - 30)
  const d1y = new Date(d); d1y.setFullYear(d1y.getFullYear() - 1)
  const d1yStr = d1y.toISOString().slice(0, 10)

  const prev1d = sorted.length >= 2 ? sorted[sorted.length - 2].value : rate
  const val1m  = findFloor(sorted, d1m.toISOString().slice(0, 10))
  const val1y  = findFloor(sorted, d1yStr)

  const pct = (cur: number, base: number | null) =>
    base != null && base !== 0 ? Math.round(((cur - base) / Math.abs(base)) * 10000) / 100 : 0

  return {
    pair,
    base,
    quote,
    rate,
    change1d: pct(rate, prev1d),
    change1m: pct(rate, val1m),
    change1y: pct(rate, val1y),
    history: thin(sorted),
    lastUpdated: latest.date,
  }
}

// ── route ──────────────────────────────────────────────────────────────────

export async function GET() {
  const start = (() => {
    const d = new Date()
    d.setFullYear(d.getFullYear() - 5)
    return d.toISOString().slice(0, 10)
  })()

  try {
    // Prices from the shared Yahoo loader, so DXY and dollar/yen match the home
    // page. FRED's daily rates, published about a week late, are the backup.
    // DX-Y.NYB is the ICE dollar index (DXY), not FRED's broad index DTWEXBGS.
    const priced = async (ticker: string, backupSeries?: string): Promise<DataPoint[]> => {
      try {
        return await loadYahooLong(ticker)
      } catch (err) {
        if (!backupSeries) return []
        console.warn(`[/api/global/forex] ${ticker} failed, using FRED:`, err instanceof Error ? err.message : err)
        return fetchFREDSeries(backupSeries, start, 3600).then(mapToSorted).catch(() => [])
      }
    }
    const [dxyArr, eurArr, jpyArr, gbpArr, audArr, btcKlines, btcYahoo] = await Promise.all([
      priced('DX-Y.NYB'),
      priced('EURUSD=X', 'DEXUSEU'),
      priced('JPY=X', 'DEXJPUS'), // both are yen per dollar
      priced('GBPUSD=X', 'DEXUSUK'),
      priced('AUDUSD=X', 'DEXUSAL'),
      fetchKlines('BTCUSDT', '1d', 400).catch(() => []), // used when Yahoo has nothing
      priced('BTC-USD'),
    ])

    // DXY latest + 200-day MA
    const dxyLatest = dxyArr.at(-1)?.value ?? 0
    const dxyValues = dxyArr.map((p) => p.value)
    const dxyMa200  = sma(dxyValues, 200)

    const btcHistory: DataPoint[] =
      btcYahoo.length > 0
        ? btcYahoo
        : btcKlines.map((k) => ({
            date:  new Date(k.openTime).toISOString().slice(0, 10),
            value: parseFloat(k.close),
          }))

    const body: ForexData = {
      dxy: {
        latest:      dxyLatest,
        history:     dxyArr, // every day, for its 200-day average
        ma200:       dxyMa200,
        lastUpdated: dxyArr.at(-1)?.date ?? '',
      },
      pairs: {
        eurusd: buildForexPair(eurArr, 'EURUSD', 'EUR', 'USD'),
        usdjpy: buildForexPair(jpyArr, 'USDJPY', 'USD', 'JPY'),
        gbpusd: buildForexPair(gbpArr, 'GBPUSD', 'GBP', 'USD'),
        audusd: buildForexPair(audArr, 'AUDUSD', 'AUD', 'USD'),
      },
      btcHistory: thin(btcHistory),
    }

    return NextResponse.json(body, {
      headers: { 'Cache-Control': 's-maxage=300, stale-while-revalidate=600' },
    })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}