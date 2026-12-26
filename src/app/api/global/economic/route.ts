import { NextResponse } from 'next/server'
import { fetchFREDSeries } from '@/lib/api/fred'
import { recessionOdds } from '@/lib/calc/recession'
import { shiftMonths, thin } from '@/lib/calc/series-stats'

export type DataPoint = { date: string; value: number }

export type RecessionBand = { start: string; end: string }

export interface EconomicData {
  inflation: {
    cpiYoY: DataPoint[]
    coreCpiYoY: DataPoint[]
    corePceYoY: DataPoint[]
    ppiYoY: DataPoint[]
    latest: {
      cpi: { yoy: number; mom: number; date: string }
      coreCpi: { yoy: number; mom: number; date: string }
      corePce: { yoy: number; mom: number; date: string }
      ppi: { yoy: number; mom: number; date: string }
    }
  }
  employment: {
    unemployment: DataPoint[]
    nfpMoM: DataPoint[]
    initialClaims: DataPoint[]
    initialClaimsMA4: DataPoint[]
    lfpr: DataPoint[]
    latest: {
      unemployment: { value: number; change: number; date: string }
      nfp: { value: number; date: string }
      claims: { value: number; ma4: number; date: string }
      lfpr: { value: number; change: number; date: string }
    }
  }
  output: {
    ismPmi: DataPoint[]
    industrialProdYoY: DataPoint[]
    michiganSentiment: DataPoint[]
    retailSalesMoM: DataPoint[]
    latest: {
      ism: { value: number; change: number; date: string }
      industrialProd: { yoy: number; date: string }
      michigan: { value: number; change: number; date: string }
      retailSales: { mom: number; date: string }
    }
  }
  leading: {
    yieldCurve10y2y: DataPoint[]
    yieldCurve10y3m: DataPoint[]
    cfnai: DataPoint[]
    latest: {
      spread10y2y: { value: number; date: string }
      spread10y3m: { value: number; date: string }
      cfnai: { value: number; date: string }
    }
  }
  pmi: {
    usManufacturing: DataPoint[]
    usServices:      DataPoint[]
    globalComposite: DataPoint[]
    latest: {
      usMfg:           { value: number; change: number; date: string }
      usServices:      { value: number; change: number; date: string }
      globalComposite: { value: number; change: number; date: string }
    }
  }
  /** What the three gauges read, longest history first where it matters. */
  gauges: {
    /** Chicago Fed financial conditions, from 1971: 0 is average, above is tighter. */
    conditions: DataPoint[]
    conditionsAdjusted: DataPoint[]
    stress: DataPoint[]
    /** Chance of recession a year on, in percent, dated at the month it is about. */
    recessionOdds: DataPoint[]
    sahm: DataPoint[]
    /** Chance that a recession is under way, in percent. */
    recessionNow: DataPoint[]
    activity3m: DataPoint[]
    gdp: DataPoint[]
    gdpNow: DataPoint[]
    weekly: DataPoint[]
    /** The Fed's own estimate of long-run growth, in percent. */
    longRunGrowth: number | null
  }
  recessionBands: RecessionBand[]
}

// ── helpers ────────────────────────────────────────────────────────────────

function mapToArray(map: Map<string, number>): DataPoint[] {
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value]) => ({ date, value }))
}

/** YoY % change for a monthly index series (e.g. CPI, INDPRO). */
function computeYoY(sorted: DataPoint[]): DataPoint[] {
  const map = new Map(sorted.map((p) => [p.date, p.value]))
  const result: DataPoint[] = []
  for (const p of sorted) {
    const yr = parseInt(p.date.slice(0, 4))
    const priorKey = `${yr - 1}${p.date.slice(4)}`
    const prior = map.get(priorKey)
    if (prior != null && prior !== 0) {
      result.push({
        date: p.date,
        value: Math.round(((p.value - prior) / Math.abs(prior)) * 1000) / 10,
      })
    }
  }
  return result
}

// Month-on-month figures are only produced when the month before exists. Some
// months were never published (US CPI, October 2025), and comparing across the
// gap would show two months of change as one.

/** Absolute MoM change (e.g. NFP in thousands). */
function computeMoMChange(sorted: DataPoint[]): DataPoint[] {
  return sorted.flatMap((p, i) => {
    const prior = sorted[i - 1]
    if (!prior || prior.date !== shiftMonths(p.date, -1)) return []
    return [{ date: p.date, value: Math.round((p.value - prior.value) * 10) / 10 }]
  })
}

/** MoM % change (e.g. retail sales). */
function computeMoMPct(sorted: DataPoint[]): DataPoint[] {
  return sorted.flatMap((p, i) => {
    const prior = sorted[i - 1]
    if (!prior || prior.value === 0 || prior.date !== shiftMonths(p.date, -1)) return []
    return [{ date: p.date, value: Math.round(((p.value - prior.value) / Math.abs(prior.value)) * 1000) / 10 }]
  })
}

/** 4-period moving average. */
function compute4PMA(sorted: DataPoint[]): DataPoint[] {
  const result: DataPoint[] = []
  for (let i = 3; i < sorted.length; i++) {
    const avg =
      (sorted[i].value + sorted[i - 1].value + sorted[i - 2].value + sorted[i - 3].value) / 4
    result.push({ date: sorted[i].date, value: Math.round(avg) })
  }
  return result
}

function computeRecessionBands(map: Map<string, number>, startFilter: string): RecessionBand[] {
  const sorted = Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .filter(([d]) => d >= startFilter)
  const bands: RecessionBand[] = []
  let inRecession = false
  let start = ''
  for (const [date, value] of sorted) {
    if (!inRecession && value === 1) {
      inRecession = true
      start = date
    } else if (inRecession && value === 0) {
      inRecession = false
      bands.push({ start, end: date })
    }
  }
  if (inRecession) bands.push({ start, end: sorted[sorted.length - 1][0] })
  return bands
}

function r1(v: number): number {
  return Math.round(v * 10) / 10
}

function last(arr: DataPoint[]): DataPoint | undefined {
  return arr[arr.length - 1]
}

function prev(arr: DataPoint[]): DataPoint | undefined {
  return arr[arr.length - 2]
}

// ── route ─────────────────────────────────────────────────────────────────

export async function GET() {
  try {
    if (!process.env.FRED_API_KEY) {
      return NextResponse.json({ error: 'FRED_API_KEY not configured' }, { status: 500 })
    }

    const settled = await Promise.allSettled([
      fetchFREDSeries('CPIAUCSL',        '1995-01-01', 21600),
      fetchFREDSeries('CPILFESL',        '1995-01-01', 21600),
      fetchFREDSeries('PCEPILFE',        '1995-01-01', 21600),
      fetchFREDSeries('PPIFIS',          '2009-01-01', 21600), // PPI final demand, the headline figure (starts Nov 2009)
      fetchFREDSeries('UNRATE',          '1995-01-01', 21600),
      fetchFREDSeries('PAYEMS',          '1995-01-01', 21600),
      fetchFREDSeries('ICSA',            '1995-01-01', 21600),
      fetchFREDSeries('CIVPART',         '1995-01-01', 21600),
      fetchFREDSeries('BSCICP02USM460S', '2012-01-01', 21600), // OECD Mfg Business Confidence (data from ~2012)
      fetchFREDSeries('INDPRO',          '1995-01-01', 21600),
      fetchFREDSeries('UMCSENT',         '1995-01-01', 21600),
      fetchFREDSeries('RSXFS',           '1995-01-01', 21600),
      fetchFREDSeries('T10Y2Y',          '1995-01-01', 21600),
      fetchFREDSeries('T10Y3M',          '1995-01-01', 21600),
      fetchFREDSeries('CFNAI',           '1995-01-01', 21600),
      fetchFREDSeries('BSCICP03USM460S', '2012-01-01', 21600), // OECD US Services Business Confidence (data from ~2012)
      fetchFREDSeries('BSCICP02OTQ460S', '2012-01-01', 21600), // OECD Global Composite (data from ~2012)
      fetchFREDSeries('USREC',           '1995-01-01', 86400), // NBER recession indicator (daily cache)
      fetchFREDSeries('NFCI',            '1971-01-01', 21600), // whole history, to rank today against it
      fetchFREDSeries('ANFCI',           '1995-01-01', 21600),
      fetchFREDSeries('STLFSI4',         '1995-01-01', 21600),
      fetchFREDSeries('GS10',            '1994-01-01', 21600), // monthly averages, as the New York Fed's model uses
      fetchFREDSeries('TB3MS',           '1994-01-01', 21600),
      fetchFREDSeries('SAHMREALTIME',    '1995-01-01', 21600),
      fetchFREDSeries('RECPROUSM156N',   '1995-01-01', 21600),
      fetchFREDSeries('CFNAIMA3',        '1995-01-01', 21600),
      fetchFREDSeries('A191RL1Q225SBEA', '1995-01-01', 21600),
      fetchFREDSeries('GDPNOW',          '2011-01-01', 21600),
      fetchFREDSeries('WEI',             '2008-01-01', 21600),
      fetchFREDSeries('GDPC1MDLR',       '2012-01-01', 86400),
    ])
    const emptyMap = () => new Map<string, number>()
    const getMap = (r: PromiseSettledResult<Map<string, number>>) =>
      r.status === 'fulfilled' ? r.value : emptyMap()
    const [
      cpiMap, coreCpiMap, corePceMap, ppiMap,
      unempMap, payemsMap, icsaMap, civpartMap,
      napmMap, indproMap, umcsentMap, rsxfsMap,
      t10y2yMap, t10y3mMap, cfnaiMap,
      servicesConfMap, globalCompMap, usrecMap,
      nfciMap, anfciMap, stressMap, gs10Map, billMap, sahmMap, recProbMap, cfnai3Map, gdpMap, gdpNowMap, weiMap, longRunMap,
    ] = settled.map(getMap)

    // ── Inflation ───────────────────────────────────────────────────────
    const cpiArr     = mapToArray(cpiMap)
    const coreCpiArr = mapToArray(coreCpiMap)
    const corePceArr = mapToArray(corePceMap)
    const ppiArr     = mapToArray(ppiMap)

    const cpiYoY     = computeYoY(cpiArr)
    const coreCpiYoY = computeYoY(coreCpiArr)
    const corePceYoY = computeYoY(corePceArr)
    const ppiYoY     = computeYoY(ppiArr)

    const cpiMoM     = computeMoMPct(cpiArr)
    const coreCpiMoM = computeMoMPct(coreCpiArr)
    const corePceMoM = computeMoMPct(corePceArr)
    const ppiMoM     = computeMoMPct(ppiArr)

    // ── Employment ──────────────────────────────────────────────────────
    const unemploymentArr  = mapToArray(unempMap)
    const payemsArr        = mapToArray(payemsMap)
    const nfpMoMArr        = computeMoMChange(payemsArr)   // thousands of persons
    const icsaArr          = mapToArray(icsaMap)           // weekly, thousands
    const icsaMA4Arr       = compute4PMA(icsaArr)
    const civpartArr       = mapToArray(civpartMap)

    // ── Output & Sentiment ──────────────────────────────────────────────
    const ismArr           = mapToArray(napmMap)
    const indproArr        = mapToArray(indproMap)
    const indproYoYArr     = computeYoY(indproArr)
    const umcsentArr       = mapToArray(umcsentMap)
    const rsxfsArr         = mapToArray(rsxfsMap)
    const rsxfsMoMArr      = computeMoMPct(rsxfsArr)

    // ── Leading Indicators ──────────────────────────────────────────────
    const t10y2yArr  = mapToArray(t10y2yMap)
    const t10y3mArr  = mapToArray(t10y3mMap)
    const cfnaiArr   = mapToArray(cfnaiMap)

    // ── PMI / Business Activity ─────────────────────────────────────────
    const usServicesArr = mapToArray(servicesConfMap)
    const globalCompArr = mapToArray(globalCompMap)

    // ── Recession Bands ─────────────────────────────────────────────────
    const recessionBands = computeRecessionBands(usrecMap, '1995-01-01')

    const data: EconomicData = {
      inflation: {
        cpiYoY,
        coreCpiYoY,
        corePceYoY,
        ppiYoY,
        latest: {
          cpi:     { yoy: r1(last(cpiYoY)?.value ?? 0),     mom: r1(last(cpiMoM)?.value ?? 0),     date: last(cpiYoY)?.date ?? '' },
          coreCpi: { yoy: r1(last(coreCpiYoY)?.value ?? 0), mom: r1(last(coreCpiMoM)?.value ?? 0), date: last(coreCpiYoY)?.date ?? '' },
          corePce: { yoy: r1(last(corePceYoY)?.value ?? 0), mom: r1(last(corePceMoM)?.value ?? 0), date: last(corePceYoY)?.date ?? '' },
          ppi:     { yoy: r1(last(ppiYoY)?.value ?? 0),     mom: r1(last(ppiMoM)?.value ?? 0),     date: last(ppiYoY)?.date ?? '' },
        },
      },
      employment: {
        unemployment:     unemploymentArr,
        nfpMoM:           nfpMoMArr,
        initialClaims:    icsaArr,
        initialClaimsMA4: icsaMA4Arr,
        lfpr:             civpartArr,
        latest: {
          unemployment: {
            value:  r1(last(unemploymentArr)?.value ?? 0),
            change: r1((last(unemploymentArr)?.value ?? 0) - (prev(unemploymentArr)?.value ?? 0)),
            date:   last(unemploymentArr)?.date ?? '',
          },
          nfp: {
            value: r1(last(nfpMoMArr)?.value ?? 0),
            date:  last(nfpMoMArr)?.date ?? '',
          },
          claims: {
            value: Math.round(last(icsaArr)?.value ?? 0),
            ma4:   Math.round(last(icsaMA4Arr)?.value ?? 0),
            date:  last(icsaArr)?.date ?? '',
          },
          lfpr: {
            value:  r1(last(civpartArr)?.value ?? 0),
            change: r1((last(civpartArr)?.value ?? 0) - (prev(civpartArr)?.value ?? 0)),
            date:   last(civpartArr)?.date ?? '',
          },
        },
      },
      output: {
        ismPmi:            ismArr,
        industrialProdYoY: indproYoYArr,
        michiganSentiment: umcsentArr,
        retailSalesMoM:    rsxfsMoMArr,
        latest: {
          ism: {
            value:  r1(last(ismArr)?.value ?? 0),
            change: r1((last(ismArr)?.value ?? 0) - (prev(ismArr)?.value ?? 0)),
            date:   last(ismArr)?.date ?? '',
          },
          industrialProd: {
            yoy:  r1(last(indproYoYArr)?.value ?? 0),
            date: last(indproYoYArr)?.date ?? '',
          },
          michigan: {
            value:  r1(last(umcsentArr)?.value ?? 0),
            change: r1((last(umcsentArr)?.value ?? 0) - (prev(umcsentArr)?.value ?? 0)),
            date:   last(umcsentArr)?.date ?? '',
          },
          retailSales: {
            mom:  r1(last(rsxfsMoMArr)?.value ?? 0),
            date: last(rsxfsMoMArr)?.date ?? '',
          },
        },
      },
      leading: {
        yieldCurve10y2y: thin(t10y2yArr),
        yieldCurve10y3m: thin(t10y3mArr),
        cfnai:           cfnaiArr,
        latest: {
          spread10y2y: { value: r1(last(t10y2yArr)?.value ?? 0), date: last(t10y2yArr)?.date ?? '' },
          spread10y3m: { value: r1(last(t10y3mArr)?.value ?? 0), date: last(t10y3mArr)?.date ?? '' },
          cfnai:       { value: r1(last(cfnaiArr)?.value ?? 0),  date: last(cfnaiArr)?.date ?? '' },
        },
      },
      pmi: {
        usManufacturing: ismArr,
        usServices:      usServicesArr,
        globalComposite: globalCompArr,
        latest: {
          usMfg: {
            value:  r1(last(ismArr)?.value ?? 0),
            change: r1((last(ismArr)?.value ?? 0) - (prev(ismArr)?.value ?? 0)),
            date:   last(ismArr)?.date ?? '',
          },
          usServices: {
            value:  r1(last(usServicesArr)?.value ?? 0),
            change: r1((last(usServicesArr)?.value ?? 0) - (prev(usServicesArr)?.value ?? 0)),
            date:   last(usServicesArr)?.date ?? '',
          },
          globalComposite: {
            value:  r1(last(globalCompArr)?.value ?? 0),
            change: r1((last(globalCompArr)?.value ?? 0) - (prev(globalCompArr)?.value ?? 0)),
            date:   last(globalCompArr)?.date ?? '',
          },
        },
      },
      gauges: {
        conditions:         mapToArray(nfciMap),
        conditionsAdjusted: mapToArray(anfciMap),
        stress:             mapToArray(stressMap),
        recessionOdds:      recessionOdds(mapToArray(gs10Map), mapToArray(billMap)),
        sahm:               mapToArray(sahmMap),
        recessionNow:       mapToArray(recProbMap),
        activity3m:         mapToArray(cfnai3Map),
        gdp:                mapToArray(gdpMap),
        gdpNow:             mapToArray(gdpNowMap),
        weekly:             mapToArray(weiMap),
        longRunGrowth:      last(mapToArray(longRunMap))?.value ?? null,
      },
      recessionBands,
    }

    return NextResponse.json(data, {
      headers: { 'Cache-Control': 's-maxage=21600, stale-while-revalidate=43200' },
    })
  } catch (err) {
    console.error('[/api/global/economic]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
