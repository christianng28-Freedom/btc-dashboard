'use client'
import { useMemo } from 'react'
import { monthYear, shortDate } from '@/components/home/ui'
import { GaugeTile } from '@/components/look/GaugeTile'
import { keyFigure } from '@/components/look/KeyFigures'
import { latest, moveOver, ridge, since, yearsAgo } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import { ChartTile, pct, stateOf } from '@/components/look/tiles'
import { useSpan } from '@/components/look/useSpan'
import { useEconomicData } from '@/hooks/useEconomicData'
import { signed } from '@/lib/format'

const FRED = 'https://fred.stlouisfed.org/series/'
const one = (v: number) => `${v.toFixed(1)}%`
const whole = (v: number) => Math.round(v).toLocaleString('en-GB')
const monthName = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })
/** Payrolls arrive in thousands. */
const jobs = (v: number) => `${v < 0 ? '−' : '+'}${whole(Math.abs(v) * 1000)}`

const quarter = (d: string) => `${['first', 'second', 'third', 'fourth'][Math.floor((Number(d.slice(5, 7)) - 1) / 3)]} quarter`
const TEAL = '#3fcbb7'
const ORANGE = '#ff8a5c'

export default function EconomicPage() {
  const query = useEconomicData()
  const { data } = query
  const { start, cut, over, control } = useSpan('economic', ['6M', '1Y', '5Y', '10Y', '20Y', '30Y'], '10Y')
  const state = stateOf(query)
  const inf = data?.inflation
  const emp = data?.employment
  const out = data?.output
  const lead = data?.leading
  const shared = { state, bands: data?.recessionBands ?? [], bandLabel: 'Recession', className: 'sm:col-span-2' }

  const g = data?.gauges
  const now = {
    conditions: latest(g?.conditions),
    adjusted: latest(g?.conditionsAdjusted),
    stress: latest(g?.stress),
    odds: latest(g?.recessionOdds),
    sahm: latest(g?.sahm),
    recession: latest(g?.recessionNow),
    activity: latest(g?.activity3m),
    gdp: latest(g?.gdp),
    gdpNow: latest(g?.gdpNow),
    weekly: latest(g?.weekly),
  }
  // Where this week's conditions rank among every week since 1971
  const rank = useMemo(() => {
    const all = g?.conditions ?? []
    const today = latest(all)?.value ?? 0
    return Math.round((all.filter((p) => (today < 0 ? p.value > today : p.value < today)).length / (all.length || 1)) * 100)
  }, [g])
  const eased = moveOver(g?.conditions, 91)
  const steady = g?.longRunGrowth ?? 2

  const ridges = useMemo(() => {
    if (!data) return null
    const from = yearsAgo(10)
    const year = 365
    return [
      ridge('inflation (CPI)', data.inflation.cpiYoY, one, year, from),
      ridge('core PCE', data.inflation.corePceYoY, one, year, from),
      ridge('unemployment', data.employment.unemployment, one, year, from),
      ridge('sentiment', data.output.michiganSentiment, (v) => v.toFixed(1), year, from),
      ridge('factory output', data.output.industrialProdYoY, (v) => pct(v), year, from),
      ridge('participation', data.employment.lfpr, one, year, from),
      ridge('yield curve', data.leading.yieldCurve10y2y, (v) => signed(v, 2, ' pts'), year, from),
    ]
  }, [data])

  return (
    <TabPage
      tab="economic"
      title="The US economy"
      lead={
        inf && emp
          ? `Inflation is ${one(inf.latest.cpi.yoy)}, against the Fed's 2% goal. Unemployment is ${one(emp.latest.unemployment.value)}, and employers ${emp.latest.nfp.value < 0 ? 'cut' : 'added'} ${whole(Math.abs(emp.latest.nfp.value) * 1000)} jobs in ${monthName(emp.latest.nfp.date)}.`
          : 'Inflation, jobs, output and the signals that lead them.'
      }
      ridges={ridges}
      years={10}
      caption="Teal is higher than a year ago, orange lower."
      span={control}
      figuresNote={`Change ${over}.`}
      figures={[
        keyFigure('Inflation (CPI)', cut(inf?.cpiYoY), one, 'points'),
        keyFigure('Core PCE', cut(inf?.corePceYoY), one, 'points'),
        keyFigure('Unemployment', cut(emp?.unemployment), one, 'points'),
        { ...keyFigure('Jobs added', cut(emp?.nfpMoM), jobs), move: null, detail: emp && `in ${monthName(emp.latest.nfp.date)}` },
        { ...keyFigure('Retail sales', cut(out?.retailSalesMoM), (v) => pct(v)), move: null, detail: out && `in ${monthName(out.latest.retailSales.date)}` },
        keyFigure('Sentiment', cut(out?.michiganSentiment), (v) => v.toFixed(1), 'points'),
      ]}
    >
      <Group title="How healthy is the economy?" nav="Health gauges" grid="grid gap-3 sm:gap-4 lg:grid-cols-3">
        <GaugeTile
          tone="teal"
          state={state}
          question="Is it growing?"
          measure="Growth this quarter, at a yearly pace"
          value={now.gdpNow?.value}
          format={(v) => pct(v)}
          axis={(v) => pct(v, 0)}
          dial={{ from: -4, to: 8, zones: [{ to: 0, label: 'Shrinking', color: ORANGE }, { to: steady / 2, label: 'Slow', color: '#ffc27a' }, { to: steady * 1.5, label: 'Normal', color: '#86c4ff' }, { to: 8, label: 'Fast', color: TEAL }] }}
          detail={now.gdpNow && `Atlanta Fed estimate for the ${quarter(now.gdpNow.date)}. The Fed’s long-run pace is ${steady.toFixed(1)}%.`}
          checks={[
            ...(now.gdp ? [{ name: `Official, ${quarter(now.gdp.date)}`, value: pct(now.gdp.value), says: now.gdp.value < 0 ? 'Shrinking' : now.gdp.value < steady ? 'Below usual' : 'Above usual', worry: now.gdp.value < 0 }] : []),
            ...(now.weekly ? [{ name: 'Weekly index, on a year ago', value: pct(now.weekly.value), says: now.weekly.value < 0 ? 'Shrinking' : now.weekly.value < steady ? 'Below usual' : 'Above usual', worry: now.weekly.value < 0 }] : []),
            ...(now.activity ? [{ name: 'Activity index, 3 months', value: signed(now.activity.value, 2), says: now.activity.value < -0.7 ? 'Very weak' : Math.abs(now.activity.value) < 0.1 ? 'About usual' : now.activity.value < 0 ? 'Below usual' : 'Above usual', worry: now.activity.value < -0.7 }] : []),
          ]}
          chartLabel="Growth each quarter, official and estimated"
          lines={[{ name: 'Official', data: cut(g?.gdp), kind: 'bars', color: '#4d9f95' }, { name: 'Estimate', data: cut(g?.gdpNow), color: '#ffffff' }]}
          bands={shared.bands}
          clip
          source="FRED: GDPNOW, A191RL1Q225SBEA, WEI and CFNAIMA3"
          sourceHref={`${FRED}GDPNOW`}
        />
        <GaugeTile
          tone="violet"
          state={state}
          question="Is a recession coming?"
          measure="Chance of one in 12 months, from the yield curve"
          value={now.odds?.value}
          format={(v) => `${v.toFixed(v < 10 ? 1 : 0)}%`}
          axis={(v) => `${v}%`}
          dial={{ from: 0, to: 100, zones: [{ to: 30, label: 'Low', color: TEAL }, { to: 100, label: 'Warning', color: ORANGE }] }}
          detail={now.odds && `New York Fed model, for ${monthYear(now.odds.date)}. It has passed 30% around every recession since 1968.`}
          checks={[
            ...(now.sahm ? [{ name: 'Sahm rule, from unemployment', value: signed(now.sahm.value, 2), says: now.sahm.value >= 0.5 ? 'Triggered' : 'Under 0.50', worry: now.sahm.value >= 0.5 }] : []),
            ...(now.recession ? [{ name: 'Chance it has begun', value: `${now.recession.value.toFixed(1)}%`, says: now.recession.value >= 20 ? 'Raised' : 'Low', worry: now.recession.value >= 20 }] : []),
            ...(now.activity ? [{ name: 'Activity index, 3 months', value: signed(now.activity.value, 2), says: now.activity.value < -0.7 ? 'Under −0.70' : 'Over −0.70', worry: now.activity.value < -0.7 }] : []),
          ]}
          chartLabel="The chance, drawn at the month it is about"
          lines={[{ name: 'Chance of recession', data: since(g?.recessionOdds, start), kind: 'area' }]}
          bands={shared.bands}
          marks={[{ y: 30, label: '30% warning line' }]}
          zero
          note="Not certain: it reached 71% for May 2024, and no recession came."
          source="New York Fed model on FRED: GS10 and TB3MS, with SAHMREALTIME, RECPROUSM156N and CFNAIMA3"
          sourceHref="https://www.newyorkfed.org/research/capital_markets/ycfaq"
        />
        <GaugeTile
          tone="ocean"
          state={state}
          question="Is money easy or tight?"
          measure="Chicago Fed financial conditions, 105 measures"
          value={now.conditions?.value}
          format={(v) => signed(v, 2)}
          axis={(v) => signed(v, 1)}
          dial={{ from: -1, to: 1, zones: [{ to: 0, label: 'Easier than usual', color: TEAL }, { to: 1, label: 'Tighter than usual', color: ORANGE }] }}
          detail={now.conditions && `${now.conditions.value < 0 ? 'Easier' : 'Tighter'} than ${rank}% of weeks since 1971. Zero is average.`}
          checks={[
            ...(now.adjusted ? [{ name: 'Allowing for the economy', value: signed(now.adjusted.value, 2), says: now.adjusted.value < 0 ? 'Easy' : 'Tight', worry: now.adjusted.value > 0 }] : []),
            ...(now.stress ? [{ name: 'Market stress, St. Louis Fed', value: signed(now.stress.value, 2), says: now.stress.value > 0 ? 'Above usual' : 'Below usual', worry: now.stress.value > 0 }] : []),
            ...(eased != null ? [{ name: 'Change over three months', value: signed(eased, 2), says: Math.abs(eased) < 0.05 ? 'Little changed' : eased < 0 ? 'Getting easier' : 'Getting tighter', worry: eased >= 0.05 }] : []),
          ]}
          chartLabel="Above zero, money is tighter than usual"
          lines={[{ name: 'Conditions', data: cut(g?.conditions) }]}
          bands={shared.bands}
          marks={[{ y: 0, label: 'Average' }]}
          note="Easy money tends to lift shares and Bitcoin. Tight money weighs on them."
          source="FRED: NFCI, ANFCI and STLFSI4"
          sourceHref={`${FRED}NFCI`}
        />
      </Group>

      <Group title="Inflation">
        <ChartTile
          {...shared}
          className="sm:col-span-2 xl:col-span-4"
          tone="ember"
          label="Consumer prices (CPI), on a year earlier"
          value={inf && one(inf.latest.cpi.yoy)}
          detail={inf && `${pct(inf.latest.cpi.mom)} on the month, ${monthYear(inf.latest.cpi.date)}`}
          stats={
            inf && [
              { label: 'Core CPI', value: one(inf.latest.coreCpi.yoy), detail: `${pct(inf.latest.coreCpi.mom)} on the month` },
              { label: 'Core PCE, the Fed’s measure', value: one(inf.latest.corePce.yoy), detail: `${pct(inf.latest.corePce.mom)} on the month` },
              { label: 'Producer prices (PPI)', value: one(inf.latest.ppi.yoy), detail: `${pct(inf.latest.ppi.mom)} on the month` },
            ]
          }
          lines={[
            { name: 'CPI', data: cut(inf?.cpiYoY), bold: true },
            { name: 'Core CPI', data: cut(inf?.coreCpiYoY) },
            { name: 'Core PCE', data: cut(inf?.corePceYoY) },
            { name: 'PPI', data: cut(inf?.ppiYoY) },
          ]}
          height={270}
          format={one}
          axis={(v) => `${v}%`}
          marks={[{ y: 2, label: 'Fed’s 2% goal' }]}
          source="FRED: CPIAUCSL, CPILFESL, PCEPILFE and PPIFIS (final demand, from November 2010)"
          sourceHref={`${FRED}CPIAUCSL`}
        />
      </Group>

      <Group title="Jobs">
        <ChartTile
          {...shared}
          tone="violet"
          label="Unemployment rate"
          value={emp && one(emp.latest.unemployment.value)}
          detail={emp && `${signed(emp.latest.unemployment.change, 1, ' points')} on the month, ${monthYear(emp.latest.unemployment.date)}`}
          lines={[{ name: 'Unemployment', data: cut(emp?.unemployment), kind: 'area' }]}
          format={one}
          axis={(v) => `${v}%`}
          marks={[{ y: 4, label: 'About 4% counts as full employment' }]}
          source="FRED: UNRATE, seasonally adjusted"
          sourceHref={`${FRED}UNRATE`}
        />
        <ChartTile
          {...shared}
          tone="navy"
          label="Jobs added each month"
          value={emp && jobs(emp.latest.nfp.value)}
          detail={emp && `Nonfarm payrolls, ${monthYear(emp.latest.nfp.date)}`}
          lines={[{ name: 'Payrolls', data: cut(emp?.nfpMoM), kind: 'bars' }]}
          format={jobs}
          axis={(v) => (v ? `${v < 0 ? '−' : ''}${Math.abs(v) >= 1000 ? `${Math.abs(v) / 1000}m` : `${Math.abs(v)}k`}` : '0')}
          clip
          source="FRED: PAYEMS"
          sourceHref={`${FRED}PAYEMS`}
        />
        <ChartTile
          {...shared}
          tone="rose"
          label="New jobless claims each week"
          value={emp && whole(emp.latest.claims.value)}
          detail={emp && `Four-week average ${whole(emp.latest.claims.ma4)}, week of ${shortDate(emp.latest.claims.date)}`}
          lines={[
            { name: 'Weekly', data: cut(emp?.initialClaims), color: '#f07ba8' },
            { name: 'Four-week average', data: cut(emp?.initialClaimsMA4), color: '#ffffff' },
          ]}
          format={whole}
          axis={(v) => (v >= 1e6 ? `${v / 1e6}m` : v ? `${v / 1000}k` : '0')}
          clip
          source="FRED: ICSA"
          sourceHref={`${FRED}ICSA`}
        />
        <ChartTile
          {...shared}
          tone="teal"
          label="People working or looking for work"
          value={emp && one(emp.latest.lfpr.value)}
          detail={emp && `Participation rate, ${signed(emp.latest.lfpr.change, 1, ' points')} on the month, ${monthYear(emp.latest.lfpr.date)}`}
          lines={[{ name: 'Participation', data: cut(emp?.lfpr), kind: 'area' }]}
          format={one}
          source="FRED: CIVPART, share of the civilian population"
          sourceHref={`${FRED}CIVPART`}
        />
      </Group>

      <Group title="Output and confidence" nav="Output">
        <ChartTile
          {...shared}
          tone="ocean"
          label="Factory confidence"
          value={out && signed(out.latest.ism.value, 1)}
          detail={out && `${out.latest.ism.value >= 0 ? 'Above zero, so growing' : 'Below zero, so shrinking'}. ${signed(out.latest.ism.change, 1)} on the month, ${monthYear(out.latest.ism.date)}`}
          lines={[{ name: 'Confidence', data: cut(out?.ismPmi), kind: 'area' }]}
          format={(v) => signed(v, 1)}
          axis={(v) => signed(v, 0)}
          marks={[{ y: 0, label: 'Neutral' }]}
          note={
            <>
              A free stand-in for the business surveys (PMIs), whose own figures need a subscription. See the live{' '}
              <a href="https://tradingeconomics.com/united-states/business-confidence" target="_blank" rel="noopener noreferrer" className="text-white underline underline-offset-2">manufacturing</a>
              {' '}and{' '}
              <a href="https://tradingeconomics.com/united-states/non-manufacturing-pmi" target="_blank" rel="noopener noreferrer" className="text-white underline underline-offset-2">services</a>
              {' '}surveys on Trading Economics, where above 50 means growing.
            </>
          }
          source="FRED: BSCICP02USM460S, OECD business tendency survey"
          sourceHref={`${FRED}BSCICP02USM460S`}
        />
        <ChartTile
          {...shared}
          tone="plum"
          label="Industrial production, on a year earlier"
          value={out && pct(out.latest.industrialProd.yoy)}
          detail={out && monthYear(out.latest.industrialProd.date)}
          lines={[{ name: 'Production', data: cut(out?.industrialProdYoY), kind: 'area' }]}
          format={(v) => pct(v)}
          axis={(v) => pct(v, v % 1 ? 1 : 0)}
          clip
          source="FRED: INDPRO"
          sourceHref={`${FRED}INDPRO`}
        />
        <ChartTile
          {...shared}
          tone="gold"
          label="Consumer sentiment"
          value={out && out.latest.michigan.value.toFixed(1)}
          detail={out && `University of Michigan, ${signed(out.latest.michigan.change, 1)} on the month, ${monthYear(out.latest.michigan.date)}`}
          lines={[{ name: 'Sentiment', data: cut(out?.michiganSentiment), kind: 'area' }]}
          format={(v) => v.toFixed(1)}
          axis={(v) => String(v)}
          source="FRED: UMCSENT"
          sourceHref={`${FRED}UMCSENT`}
        />
        <ChartTile
          {...shared}
          tone="steel"
          label="Retail sales, on the month"
          value={out && pct(out.latest.retailSales.mom)}
          detail={out && monthYear(out.latest.retailSales.date)}
          lines={[{ name: 'Retail sales', data: cut(out?.retailSalesMoM), kind: 'bars' }]}
          format={(v) => pct(v)}
          axis={(v) => pct(v, v % 1 ? 1 : 0)}
          clip
          source="FRED: RSXFS, advance estimate"
          sourceHref={`${FRED}RSXFS`}
        />
      </Group>

      <Group title="Early signals">
        <ChartTile
          {...shared}
          tone="ember"
          label="Yield curve: 10-year less 2-year"
          value={lead && signed(latest(lead.yieldCurve10y2y)?.value ?? 0, 2, ' pts')}
          detail={lead && `${lead.latest.spread10y2y.value < 0 ? 'Inverted' : 'Not inverted'}, ${shortDate(lead.latest.spread10y2y.date)}`}
          stats={lead && [{ label: '10-year less 3-month', value: signed(latest(lead.yieldCurve10y3m)?.value ?? 0, 2, ' pts'), detail: lead.latest.spread10y3m.value < 0 ? 'Inverted' : 'Not inverted' }]}
          lines={[
            { name: 'Less 2-year', data: cut(lead?.yieldCurve10y2y) },
            { name: 'Less 3-month', data: cut(lead?.yieldCurve10y3m) },
          ]}
          height={200}
          format={(v) => signed(v, 2)}
          axis={(v) => signed(v, 1)}
          zones={[{ from: -99, to: 0, label: 'Inverted', color: '#ff8a5c' }]}
          note="The curve has usually inverted a year or more before past US recessions."
          source="FRED: T10Y2Y and T10Y3M"
          sourceHref={`${FRED}T10Y2Y`}
        />
        <ChartTile
          {...shared}
          tone="violet"
          label="Chicago Fed activity index"
          value={lead && signed(latest(lead.cfnai)?.value ?? 0, 2)}
          detail={lead && `${lead.latest.cfnai.value > 0 ? 'Growing faster than its trend' : 'Growing slower than its trend'}, ${monthYear(lead.latest.cfnai.date)}`}
          lines={[{ name: 'Activity', data: cut(lead?.cfnai), kind: 'bars' }]}
          height={200}
          format={(v) => signed(v, 2)}
          axis={(v) => signed(v, 1)}
          clip
          marks={[{ y: -0.7, label: 'Recession risk' }]}
          note="Combines 85 monthly indicators. Zero is the economy's usual pace, and three months below −0.7 has signalled recession."
          source="FRED: CFNAI"
          sourceHref={`${FRED}CFNAI`}
        />
      </Group>
    </TabPage>
  )
}
