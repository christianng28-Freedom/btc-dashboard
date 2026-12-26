import { NextResponse } from 'next/server'
import { fetchFREDLatest } from '@/lib/api/fred'
import { latestYoY } from '@/lib/calc/series-stats'

export interface MacroData {
  fedFundsLower: number
  fedFundsUpper: number
  cpiYoY: number
  cpiDate: string
  pceYoY: number
  pceDate: string
  m2Billions: number
  m2YoY: number
  m2Date: string
  tenYearYield: number
  tenYearDate: string
  dxy: number
  dxyDate: string
}

export async function GET() {
  try {
    if (!process.env.FRED_API_KEY) {
      return NextResponse.json({ error: 'FRED_API_KEY not configured' }, { status: 500 })
    }

    // Fetch all series in parallel
    const [fedLower, fedUpper, cpiObs, m2Obs, tenYObs, pceObs, dxyObs] = await Promise.all([
      fetchFREDLatest('DFEDTARL', 1),   // Fed funds target lower bound (daily)
      fetchFREDLatest('DFEDTARU', 1),   // Fed funds target upper bound (daily)
      fetchFREDLatest('CPIAUCSL', 15),  // CPI: 13 months for YoY, plus spare for gaps
      fetchFREDLatest('M2SL', 15),      // M2
      fetchFREDLatest('DGS10', 5),      // 10Y yield (daily, skip weekends)
      fetchFREDLatest('PCEPI', 15),     // PCE price index
      fetchFREDLatest('DTWEXBGS', 5),   // Fed's broad trade-weighted dollar index (not the DXY)
    ])

    // Fed funds range
    const fedFundsLower = fedLower[0]?.value ?? 0
    const fedFundsUpper = fedUpper[0]?.value ?? 0

    // Year-on-year, matched on the same month a year earlier. Counting 12 rows
    // back goes wrong when a month was never published (US CPI, October 2025).
    const cpi = latestYoY(cpiObs)
    const pce = latestYoY(pceObs)
    const m2 = latestYoY(m2Obs)
    const m2Latest = m2Obs[0]

    // 10Y yield — most recent available
    const tenY = tenYObs[0]

    // Broad dollar index — most recent available
    const dxyLatest = dxyObs[0]

    const data: MacroData = {
      fedFundsLower,
      fedFundsUpper,
      cpiYoY: Math.round((cpi?.value ?? 0) * 10) / 10,
      cpiDate: cpi?.date ?? '',
      pceYoY: Math.round((pce?.value ?? 0) * 10) / 10,
      pceDate: pce?.date ?? '',
      m2Billions: m2Latest?.value ?? 0,
      m2YoY: Math.round((m2?.value ?? 0) * 10) / 10,
      m2Date: m2Latest?.date ?? '',
      tenYearYield: tenY?.value ?? 0,
      tenYearDate: tenY?.date ?? '',
      dxy: Math.round((dxyLatest?.value ?? 0) * 100) / 100,
      dxyDate: dxyLatest?.date ?? '',
    }

    return NextResponse.json(data, {
      headers: { 'Cache-Control': 's-maxage=21600, stale-while-revalidate=43200' },
    })
  } catch (err) {
    console.error('[/api/macro]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
