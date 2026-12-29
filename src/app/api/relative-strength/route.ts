import { NextResponse } from 'next/server'
import { thin } from '@/lib/calc/series-stats'
import { loadYahooLong } from '@/lib/server/market-series'

const CG_BASE = 'https://api.coingecko.com/api/v3'

export interface RatioPoint {
  date: string
  ratio: number
  btc: number
  asset: number
}

interface RelativeStrengthResponse {
  gold: RatioPoint[]
  spx: RatioPoint[]
  dxy: RatioPoint[]
}

async function fetchBTCDaily(): Promise<Map<string, number>> {
  const url = `${CG_BASE}/coins/bitcoin/market_chart?vs_currency=usd&days=365`
  const res = await fetch(url, { next: { revalidate: 3600 } })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`CoinGecko market chart: ${res.status} ${body.slice(0, 200)}`)
  }
  const json = await res.json() as { prices: [number, number][] }
  const map = new Map<string, number>()
  for (const [ts, price] of json.prices) {
    const date = new Date(ts).toISOString().split('T')[0]
    map.set(date, price)
  }
  return map
}

function buildRatios(btc: Map<string, number>, asset: Map<string, number>): RatioPoint[] {
  const result: RatioPoint[] = []
  // The asset's own trading days, every one of the past year and weekly before
  for (const { date, value: a } of thin(Array.from(asset, ([date, value]) => ({ date, value })).sort((x, y) => x.date.localeCompare(y.date)))) {
    const b = btc.get(date)
    if (b != null && a > 0) {
      result.push({ date, ratio: Number((b / a).toPrecision(6)), btc: b, asset: a })
    }
  }
  return result
}

async function tryFetch(fn: () => Promise<Map<string, number>>, label: string): Promise<Map<string, number>> {
  try {
    return await fn()
  } catch (err) {
    console.error(`[relative-strength] ${label} failed:`, err)
    return new Map()
  }
}

export async function GET() {
  try {
    // Same loader as the home page, so gold, the S&P 500 and the DXY match it
    const load = (ticker: string) =>
      tryFetch(async () => new Map((await loadYahooLong(ticker)).map((p) => [p.date, p.value])), ticker)
    const [yahoo, goldPrices, spxPrices, dxyPrices] = await Promise.all([
      load('BTC-USD'),
      load('GC=F'),
      load('^GSPC'),
      load('DX-Y.NYB'),
    ])

    // CoinGecko has only the past year, so it is the backup
    const btcPrices = yahoo.size ? yahoo : await fetchBTCDaily()

    const data: RelativeStrengthResponse = {
      gold: buildRatios(btcPrices, goldPrices),
      spx: buildRatios(btcPrices, spxPrices),
      dxy: buildRatios(btcPrices, dxyPrices),
    }

    return NextResponse.json(data, {
      headers: { 'Cache-Control': 's-maxage=3600, stale-while-revalidate=7200' },
    })
  } catch (err) {
    console.error('[/api/relative-strength]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
