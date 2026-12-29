import { NextResponse } from 'next/server'

const CM_BASE = 'https://community-api.coinmetrics.io/v4'

/** One day since 2011. NUPL is left out because it is worked out from MVRV: see useNuplData. */
export interface MvrvPoint {
  time: number   // Unix seconds
  price: number
  mvrv: number   // market cap / realised cap
}

interface CmRow {
  asset: string
  time: string
  CapMVRVCur?: string | null
  PriceUSD?: string | null
}

export async function GET() {
  try {
    // 'community' is CoinMetrics' documented free-tier key.
    // Override with COINMETRICS_API_KEY env var for a paid/pro key.
    const apiKey = process.env.COINMETRICS_API_KEY ?? 'community'

    const allRows: CmRow[] = []
    let nextPageToken: string | null = null
    const MAX_PAGES = 3 // Safety limit to prevent unbounded pagination on Vercel

    let pageCount = 0
    do {
      const url = new URL(`${CM_BASE}/timeseries/asset-metrics`)
      url.searchParams.set('assets', 'btc')
      url.searchParams.set('metrics', 'CapMVRVCur,PriceUSD')
      url.searchParams.set('frequency', '1d')
      url.searchParams.set('start_time', '2011-01-01')
      url.searchParams.set('page_size', '10000')
      url.searchParams.set('api_key', apiKey)
      if (nextPageToken) url.searchParams.set('next_page_token', nextPageToken)

      const res = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
        next: { revalidate: 21600 }, // 6 hours
      })
      // 403 = community key blocked; return empty gracefully so the score leaves NUPL and MVRV out
      if (res.status === 403) {
        return NextResponse.json(
          { data: [] },
          { headers: { 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=3600' } }
        )
      }
      if (!res.ok) throw new Error(`CoinMetrics error: ${res.status}`)

      const json = (await res.json()) as { data: CmRow[]; next_page_token?: string }
      allRows.push(...json.data)
      nextPageToken = json.next_page_token ?? null
      pageCount++
    } while (nextPageToken && pageCount < MAX_PAGES)

    const points: MvrvPoint[] = allRows
      .filter(
        (d) =>
          d.CapMVRVCur != null &&
          d.PriceUSD != null
      )
      .map((d) => {
        return {
          time:  Math.floor(new Date(d.time).getTime() / 1000),
          price: Number(parseFloat(d.PriceUSD!).toPrecision(7)),
          mvrv:  Number(parseFloat(d.CapMVRVCur!).toFixed(6)),
        }
      })

    return NextResponse.json(
      { data: points },
      { headers: { 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=3600' } }
    )
  } catch (err) {
    console.error('NUPL route error:', err)
    return NextResponse.json({ error: 'Failed to fetch NUPL data' }, { status: 502 })
  }
}
