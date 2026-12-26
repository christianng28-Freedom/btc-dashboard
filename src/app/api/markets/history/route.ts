import { NextResponse } from 'next/server'
import type { EconomyPrint } from '@/app/api/markets/route'
import { monthsBack, monthsTrend, shiftDays, shiftMonths, type Point } from '@/lib/calc/series-stats'
import { INSTRUMENTS, type InstrumentId } from '@/lib/markets/instruments'
import { loadInstrumentSeries } from '@/lib/server/market-series'
import { loadUsMacro } from '@/lib/server/us-macro'

export const maxDuration = 30

/** Pairs rather than objects keep this response small. */
export type Series = Array<[date: string, value: number]>

export interface CyclePoint {
  date: string
  /** Changes over about three months, in percentage points. */
  inflationChange: number
  unemploymentChange: number
}

export interface MarketHistory {
  /** Two years of closes. */
  markets: Partial<Record<InstrumentId, Series>>
  /** Two years of each US figure. Fed net liquidity is in $tn. */
  economy: Partial<Record<EconomyPrint['key'], Series>>
  /** The growth and inflation readings for each of the past 12 months. */
  cycle: CyclePoint[]
}

const pairs = (points: Point[], digits: number): Series => points.map((p) => [p.date, Number(p.value.toFixed(digits))])

function lastTwoYears(points: Point[]): Point[] {
  const last = points[points.length - 1]
  return last ? points.filter((p) => p.date >= shiftMonths(last.date, -24)) : []
}

/** Change on the month before, skipping months whose neighbour was not published. */
function monthly(points: Point[], change: (from: number, to: number) => number): Point[] {
  return points.flatMap((p) => {
    const before = monthsBack(points, p.date, 1)
    return before ? [{ date: p.date, value: change(before.value, p.value) }] : []
  })
}

export async function GET() {
  if (!process.env.FRED_API_KEY) {
    return NextResponse.json({ error: 'FRED_API_KEY not configured' }, { status: 500 })
  }
  const today = new Date().toISOString().slice(0, 10)
  const [series, us] = await Promise.all([
    Promise.all(INSTRUMENTS.map((inst) => loadInstrumentSeries(inst).catch((): Point[] => []))),
    loadUsMacro(today),
  ])

  const from = shiftDays(today, -731)
  const markets: MarketHistory['markets'] = {}
  INSTRUMENTS.forEach((inst, i) => {
    const points = series[i].filter((p) => p.date >= from)
    if (points.length > 1) markets[inst.id] = pairs(points, 4)
  })

  // The target only moves at Fed meetings, so keep the days it changed
  const fed = lastTwoYears(us.fedHigh)
  const fedSteps = fed.filter((p, i) => i === 0 || i === fed.length - 1 || fed[i - 1].value !== p.value)

  const economy: MarketHistory['economy'] = {
    fedFunds: pairs(fedSteps, 2),
    cpi: pairs(lastTwoYears(us.cpiYoY), 2),
    corePce: pairs(lastTwoYears(us.corePceYoY), 2),
    ppi: pairs(lastTwoYears(us.ppiYoY), 2),
    unemployment: pairs(lastTwoYears(us.unrate), 2),
    jobs: pairs(lastTwoYears(monthly(us.payrolls, (a, b) => b - a)), 0),
    retail: pairs(lastTwoYears(monthly(us.retail, (a, b) => (b / a - 1) * 100)), 2),
    gdp: pairs(lastTwoYears(us.gdp), 2),
    m2: pairs(lastTwoYears(us.m2YoY), 2),
    netLiquidity: pairs(lastTwoYears(us.netLiquidity), 1).map(([d, v]) => [d, v / 1000]),
  }

  const upTo = (points: Point[], date: string) => points.filter((p) => p.date <= date)
  const cycle: CyclePoint[] = us.cpiYoY.slice(-12).flatMap(({ date }) => {
    const inflation = monthsTrend(upTo(us.cpiYoY, date))
    const jobless = monthsTrend(upTo(us.unrate, date))
    return inflation && jobless
      ? [{ date, inflationChange: inflation.change, unemploymentChange: jobless.change }]
      : []
  })

  const body: MarketHistory = { markets, economy, cycle }
  return NextResponse.json(body, {
    headers: { 'Cache-Control': 's-maxage=900, stale-while-revalidate=3600' },
  })
}
