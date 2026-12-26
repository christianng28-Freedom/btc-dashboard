import { NextResponse } from 'next/server'
import {
  baseline,
  monthsBack,
  monthsTrend,
  rangePosition,
  shiftDays,
  usualMove,
  type Point,
} from '@/lib/calc/series-stats'
import { computeGrowthInflation, computeRegime, type GrowthInflation, type Regime } from '@/lib/calc/regime'
import { signed } from '@/lib/format'
import { INSTRUMENTS, moveMode, type InstrumentId, type MarketSnapshot } from '@/lib/markets/instruments'
import { loadInstrumentSeries, loadPrice24hAgo } from '@/lib/server/market-series'
import { loadUsMacro } from '@/lib/server/us-macro'

export const maxDuration = 30

/** One published US figure, with the reading three months earlier for direction. */
export interface EconomyPrint {
  key: 'fedFunds' | 'cpi' | 'corePce' | 'ppi' | 'jobs' | 'unemployment' | 'gdp' | 'retail' | 'm2' | 'netLiquidity'
  label: string
  value: string
  detail: string
  /** First day of the period the figure covers, or the day it applies to. */
  asOf: string
  cadence: 'daily' | 'weekly' | 'monthly' | 'quarterly'
  href: string
}

export interface FeedStatus {
  id: string
  name: string
  ok: boolean
  late: boolean
  asOf: string | null
}

export interface MarketsData {
  generatedAt: string
  instruments: MarketSnapshot[]
  economy: EconomyPrint[]
  regime: Regime | null
  /** Same inputs with last week's market levels; CPI and M2 held constant. */
  regimeWeekAgo: number | null
  growthInflation: GrowthInflation | null
  feeds: FeedStatus[]
}

function monthName(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })
}

/** "up from 3.4% in Aug", judged on the rounded figures the reader sees. */
function versus(now: number, then: Point, digits = 1): string {
  const a = Number(now.toFixed(digits))
  const b = Number(then.value.toFixed(digits))
  const word = a > b ? 'up from' : a < b ? 'down from' : 'same as'
  return `${word} ${b.toFixed(digits)}% in ${monthName(then.date)}`
}

// Longest normal gap between a figure's period and today before it counts as late.
const MAX_AGE_DAYS = { daily: 6, weekly: 14, monthly: 95, quarterly: 225 }

function isLate(asOf: string, cadence: keyof typeof MAX_AGE_DAYS, today: string): boolean {
  return asOf < shiftDays(today, -MAX_AGE_DAYS[cadence])
}

export async function GET() {
  if (!process.env.FRED_API_KEY) {
    return NextResponse.json({ error: 'FRED_API_KEY not configured' }, { status: 500 })
  }

  const today = new Date().toISOString().slice(0, 10)

  const quiet = async (label: string, p: Promise<Point[]>): Promise<Point[]> => {
    try {
      return await p
    } catch (err) {
      console.warn(`[/api/markets] ${label} failed:`, err instanceof Error ? err.message : err)
      return []
    }
  }

  const [series, dayAgo, macro] = await Promise.all([
    Promise.all(INSTRUMENTS.map((inst) => quiet(inst.id, loadInstrumentSeries(inst)))),
    Promise.all(
      INSTRUMENTS.map((inst) =>
        inst.group === 'Crypto' ? loadPrice24hAgo(inst.source.ticker).catch(() => null) : null,
      ),
    ),
    loadUsMacro(today),
  ])
  const { fedLow, fedHigh, cpi, corePce, ppi, unrate, payrolls, gdp, retail, m2, walcl, tga, rrp } = macro
  const { cpiYoY, corePceYoY, ppiYoY, m2YoY, netLiquidity } = macro

  // ── Market snapshots ─────────────────────────────────────────────────────
  const instruments: MarketSnapshot[] = []
  INSTRUMENTS.forEach((inst, i) => {
    const points = series[i]
    const last = points[points.length - 1]
    if (!last) return
    // Crypto trades around the clock, so its day is the last 24 hours
    const ago = dayAgo[i]
    const prev =
      inst.group === 'Crypto'
        ? ago != null
          ? { value: ago, date: shiftDays(last.date, -1) }
          : null
        : (points[points.length - 2] ?? null)
    const range = rangePosition(points, 365)
    instruments.push({
      id: inst.id,
      last: last.value,
      asOf: last.date,
      prev,
      weekAgo: baseline(points, last.date, 7),
      usualWeek: usualMove(points, 7, moveMode(inst.unit)),
      range1y: range && { low: range.low, high: range.high, lowDate: range.lowDate, highDate: range.highDate },
    })
  })
  const snap = (id: InstrumentId) => instruments.find((s) => s.id === id) ?? null

  // ── US economy ───────────────────────────────────────────────────────────
  const economy: EconomyPrint[] = []
  const lowNow = fedLow[fedLow.length - 1]
  const highNow = fedHigh[fedHigh.length - 1]
  if (lowNow && highNow) {
    // Walk back to the day the current range took effect
    let i = fedHigh.length - 1
    while (i > 0 && fedHigh[i - 1].value === highNow.value) i--
    const before = i > 0 ? fedHigh[i - 1] : null
    const since = new Date(`${fedHigh[i].date}T00:00:00Z`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    })
    economy.push({
      key: 'fedFunds',
      label: 'Fed funds target',
      value: `${lowNow.value.toFixed(2)}\u2013${highNow.value.toFixed(2)}%`,
      detail: before
        ? `${highNow.value > before.value ? 'raised' : 'cut'} ${Math.abs(highNow.value - before.value).toFixed(2)} pts on ${since}`
        : `no change since ${fedHigh[0].date.slice(0, 4)}`,
      asOf: highNow.date,
      cadence: 'daily',
      href: '/global/rates',
    })
  }

  const addYoY = (key: EconomyPrint['key'], label: string, points: Point[], href: string) => {
    const t = monthsTrend(points)
    if (t) {
      economy.push({
        key,
        label,
        value: `${t.to.value.toFixed(1)}%`,
        detail: versus(t.to.value, t.from),
        asOf: t.to.date,
        cadence: 'monthly',
        href,
      })
    }
  }
  addYoY('cpi', 'CPI inflation', cpiYoY, '/global/economic')
  addYoY('corePce', 'Core PCE inflation', corePceYoY, '/global/economic')
  addYoY('ppi', 'PPI inflation', ppiYoY, '/global/economic')
  addYoY('unemployment', 'Unemployment', unrate, '/global/economic')

  const jobsNow = payrolls[payrolls.length - 1]
  const jobsPrev = jobsNow && monthsBack(payrolls, jobsNow.date, 1)
  const jobs3 = jobsNow && monthsBack(payrolls, jobsNow.date, 3)
  if (jobsNow && jobsPrev && jobs3) {
    economy.push({
      key: 'jobs',
      label: 'Jobs added',
      value: `${signed(jobsNow.value - jobsPrev.value, 0)}k`,
      detail: `3-month average ${signed((jobsNow.value - jobs3.value) / 3, 0)}k`,
      asOf: jobsNow.date,
      cadence: 'monthly',
      href: '/global/economic',
    })
  }

  const retailNow = retail[retail.length - 1]
  const retailPrev = retailNow && monthsBack(retail, retailNow.date, 1)
  if (retailNow && retailPrev) {
    economy.push({
      key: 'retail',
      label: 'Retail sales',
      value: signed((retailNow.value / retailPrev.value - 1) * 100, 1, '%'),
      detail: 'on the month before',
      asOf: retailNow.date,
      cadence: 'monthly',
      href: '/global/economic',
    })
  }

  const gdpNow = gdp[gdp.length - 1]
  const gdpPrev = gdp[gdp.length - 2]
  if (gdpNow && gdpPrev) {
    economy.push({
      key: 'gdp',
      label: 'GDP growth',
      value: `${gdpNow.value.toFixed(1)}%`,
      detail: `annualised, ${gdpPrev.value.toFixed(1)}% the quarter before`,
      asOf: gdpNow.date,
      cadence: 'quarterly',
      href: '/global/economic',
    })
  }
  addYoY('m2', 'M2 money supply', m2YoY, '/global/liquidity')

  const nlNow = netLiquidity[netLiquidity.length - 1] ?? null
  const nlPrev = nlNow ? baseline(netLiquidity, nlNow.date, 7) : null
  const nlPrev2 = nlNow ? baseline(netLiquidity, nlNow.date, 14) : null
  const nlWeek = nlNow && nlPrev ? nlNow.value - nlPrev.value : null
  if (nlNow && nlWeek != null) {
    economy.push({
      key: 'netLiquidity',
      label: 'Fed net liquidity',
      value: `$${(nlNow.value / 1000).toFixed(2)}tn`,
      detail: `${signed(nlWeek, 0).replace(/(\d)/, '$$$1')}bn on the week`,
      asOf: nlNow.date,
      cadence: 'weekly',
      href: '/global/liquidity',
    })
  }

  // ── Backdrop score ───────────────────────────────────────────────────────
  const cpiTrend = monthsTrend(cpiYoY)
  const m2Trend = monthsTrend(m2YoY)
  const unTrend = monthsTrend(unrate)
  const slow = { cpi: cpiTrend?.to.value ?? null, m2: m2Trend?.to.value ?? null }
  const regime = computeRegime({
    vix: snap('vix')?.last ?? null,
    hySpread: snap('hy')?.last ?? null,
    curve: snap('curve')?.last ?? null,
    realYield: snap('real10y')?.last ?? null,
    netLiquidity: nlWeek,
    ...slow,
  })
  const weekAgoInputs = {
    vix: snap('vix')?.weekAgo?.value ?? null,
    hySpread: snap('hy')?.weekAgo?.value ?? null,
    curve: snap('curve')?.weekAgo?.value ?? null,
    realYield: snap('real10y')?.weekAgo?.value ?? null,
    netLiquidity: nlPrev && nlPrev2 ? nlPrev.value - nlPrev2.value : null,
    ...slow,
  }
  // Only comparable when both weeks used the same set of inputs
  const weekAgo = computeRegime(weekAgoInputs)
  const regimeWeekAgo =
    regime && weekAgo && regime.missing.join() === weekAgo.missing.join() ? weekAgo.score : null

  const growthInflation = computeGrowthInflation({
    curveBps: snap('curve')?.last ?? null,
    unemploymentChange: unTrend?.change ?? null,
    inflationChange: cpiTrend?.change ?? null,
  })

  // ── Feed health ──────────────────────────────────────────────────────────
  const macroFeeds: Array<[string, string, Point[], keyof typeof MAX_AGE_DAYS]> = [
    ['DFEDTARU', 'Fed funds target', fedHigh, 'daily'],
    ['CPIAUCSL', 'CPI', cpi, 'monthly'],
    ['PCEPILFE', 'Core PCE', corePce, 'monthly'],
    ['PPIFIS', 'PPI', ppi, 'monthly'],
    ['UNRATE', 'Unemployment', unrate, 'monthly'],
    ['PAYEMS', 'Payrolls', payrolls, 'monthly'],
    ['RSAFS', 'Retail sales', retail, 'monthly'],
    ['A191RL1Q225SBEA', 'GDP', gdp, 'quarterly'],
    ['M2SL', 'M2', m2, 'monthly'],
    ['WALCL', 'Fed balance sheet', walcl, 'weekly'],
    ['WTREGEN', 'Treasury cash balance', tga, 'weekly'],
    ['RRPONTSYD', 'Reverse repo', rrp, 'daily'],
  ]
  const feeds: FeedStatus[] = [
    ...INSTRUMENTS.map((inst, i) => {
      const asOf = series[i][series[i].length - 1]?.date ?? null
      return { id: inst.id, name: inst.name, ok: asOf != null, late: asOf != null && isLate(asOf, 'daily', today), asOf }
    }),
    ...macroFeeds.map(([id, name, points, cadence]) => {
      const asOf = points[points.length - 1]?.date ?? null
      return { id, name, ok: asOf != null, late: asOf != null && isLate(asOf, cadence, today), asOf }
    }),
  ]

  if (instruments.length === 0) {
    return NextResponse.json({ error: 'No market data source responded' }, { status: 502 })
  }

  const body: MarketsData = {
    generatedAt: new Date().toISOString(),
    instruments,
    economy,
    regime,
    regimeWeekAgo,
    growthInflation,
    feeds,
  }
  return NextResponse.json(body, {
    headers: { 'Cache-Control': 's-maxage=300, stale-while-revalidate=600' },
  })
}
