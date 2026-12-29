'use client'
import { useMemo } from 'react'
import { ScoreDial, ScoreTile } from '@/components/dashboard/ScoreScale'
import { Figure, monthYear, shortDate } from '@/components/home/ui'
import { keyFigure } from '@/components/look/KeyFigures'
import { axisDollars, dated, dollars, latest, moveOver, ridge, shortDollars, since, yearsAgo } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import { ChartTile, pct, stateOf, Tile, TONES, Waiting } from '@/components/look/tiles'
import { type Point, TimeChart } from '@/components/look/TimeChart'
import { useSpan } from '@/components/look/useSpan'
import { useExtendedHistory } from '@/hooks/useExtendedHistory'
import { useFearGreed } from '@/hooks/useFearGreed'
import { useFundamentalData } from '@/hooks/useFundamentalData'
import { useMacroCharts } from '@/hooks/useMacroCharts'
import { useMacroData } from '@/hooks/useMacroData'
import { calcFundamentalScore } from '@/lib/calc/fundamental-scores'
import { SCORE_ZONES } from '@/lib/calc/score-label'
import { axisPercent, sentence } from '@/lib/format'
import { CALENDAR } from '@/lib/markets/calendar'

const percent = (v: number) => `${v.toFixed(1)}%`
const percent2 = (v: number) => `${v.toFixed(2)}%`

/** Fear is coloured as the buy side, because past lows came with it. */
const MOODS = [
  { to: 24, label: 'Extreme fear', color: SCORE_ZONES[0].color },
  { to: 44, label: 'Fear', color: SCORE_ZONES[1].color },
  { to: 55, label: 'Neutral', color: SCORE_ZONES[2].color },
  { to: 75, label: 'Greed', color: SCORE_ZONES[3].color },
  { to: 100, label: 'Extreme greed', color: SCORE_ZONES[4].color },
]

const fundingRate = (rate: number) => `${rate < 0 ? '−' : ''}${Math.abs(rate * 100).toFixed(4)}%`

function funding(rate: number): string {
  if (rate < -0.0001) return 'Those betting on a fall are paying'
  if (rate < 0.0001) return 'Close to neutral'
  if (rate < 0.0003) return 'Buyers pay a little to borrow'
  if (rate < 0.0005) return '◆ High: borrowing to buy is building up'
  return '▲ Overheated: borrowing to buy is extreme'
}

function untilThen(ms: number): string {
  const mins = Math.max(0, Math.round((ms - Date.now()) / 60_000))
  return mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`
}

/** Against the Fed's 2% target for inflation. */
const target = (v: number) => (v > 2.25 ? 'above the 2% target' : v < 1.75 ? 'below the 2% target' : 'near the 2% target')

export default function FundamentalPage() {
  const { cut, over, control } = useSpan('fundamental', ['6M', '1Y', '2Y', '5Y'], '5Y')
  const mood = useFearGreed()
  const reading = mood.current
  const futures = useFundamentalData()
  const macro = useMacroData()
  const chartsQuery = useMacroCharts()
  const { candles } = useExtendedHistory()
  const charts = chartsQuery.data
  const state = stateOf(chartsQuery)

  const score = useMemo(() => {
    // No score without real futures figures: zeros in their place would read as a mild buy
    if (!reading || !futures.data) return null
    return calcFundamentalScore({
      fearGreed: parseInt(reading.value, 10),
      oiValue: futures.data.currentOI,
      oi90dMA: futures.data.oi90dMA,
      fundingRate: futures.data.currentFundingRate,
      fedFunds: macro.data?.fedFundsUpper ?? null,
      cpiYoY: macro.data?.cpiYoY ?? null,
      pceYoY: macro.data?.pceYoY ?? null,
      m2YoY: macro.data?.m2YoY ?? null,
      tenYearYield: macro.data?.tenYearYield ?? null,
      dxy: macro.data?.dxy ?? null,
    })
  }, [reading, futures.data, macro.data])

  const feeling = reading ? parseInt(reading.value, 10) : null
  const moods = useMemo(() => cut(mood.history), [cut, mood.history])
  const month = (mood.history ?? []).slice(-30).map((m) => m.value)

  // In bitcoin, so that the line shows bets being placed and not the price moving
  const interest = useMemo(() => {
    const history = futures.data?.oiHistory ?? []
    const day = (t: number) => new Date(t).toISOString().slice(0, 10)
    return {
      held: history.map((d): Point => ({ date: day(d.timestamp), value: d.oi })),
      average: history.flatMap((d, i): Point[] => {
        const window = history.slice(Math.max(0, i - 89), i + 1)
        return window.length < 5 ? [] : [{ date: day(d.timestamp), value: window.reduce((sum, x) => sum + x.oi, 0) / window.length }]
      }),
    }
  }, [futures.data])

  const s = useMemo(() => {
    const yearly = (rows: { date: string; yoy: number | null }[] | undefined): Point[] => (rows ?? []).flatMap((r) => (r.yoy == null ? [] : [{ date: r.date, value: r.yoy }]))
    const cpi = yearly(charts?.cpi)
    return {
      upper: (charts?.fedFunds ?? []).map((d) => ({ date: d.date, value: d.upper })),
      ten: charts?.tenYear ?? [],
      cpi,
      pce: yearly(charts?.pce),
      m2: yearly(charts?.m2),
      btc: since(dated(candles, (c) => c.close), cpi[0]?.date ?? yearsAgo(5)),
    }
  }, [charts, candles])

  const ridges = useMemo(
    () =>
      charts && s.btc.length
        ? [
            ridge('Bitcoin', s.btc, (v) => dollars(Math.round(v)), 91),
            ridge('Fed rate', s.upper, percent2, 91),
            ridge('10-year yield', s.ten, percent2, 91),
            ridge('Inflation', s.cpi, percent, 91),
            ridge('Money supply growth', s.m2, percent, 91),
          ]
        : null,
    [charts, s],
  )

  const today = new Date().toISOString().slice(0, 10)
  const meeting = CALENDAR.find((e) => e.category === 'fomc' && e.date >= today)
  const wait = meeting && Math.round((Date.parse(meeting.date) - Date.parse(today)) / 86_400_000)
  const [ten, tenMove] = [latest(s.ten)?.value, moveOver(s.ten, 90)]
  const fed = charts?.fedFunds.at(-1)
  const m = macro.data
  const f = futures.data
  const futuresState = f ? 'ready' : futures.isError ? 'error' : 'loading'

  return (
    <TabPage
      tab="fundamental"
      title="Fundamental"
      lead={
        score && feeling != null
          ? `The mood is ${MOODS.find((x) => feeling <= x.to)!.label.toLowerCase()}, and futures bets are ${Math.abs(f!.oiDeviationPct).toFixed(0)}% ${f!.oiDeviationPct < 0 ? 'below' : 'above'} their 90-day average. The fundamental score is ${Math.round(score.totalScore)} out of 100: ${score.label.toLowerCase()}.`
          : 'Mood, futures and the economy behind the Bitcoin price.'
      }
      ridges={ridges}
      years={5}
      caption="Teal is higher than three months ago, orange lower."
      span={control}
      figuresNote={`Change ${over}.`}
      figures={[
        { ...keyFigure('Fear and greed', moods, (v) => v.toFixed(0), 'points', 0), detail: reading && sentence(reading.value_classification) },
        { label: 'Open interest', value: f && shortDollars(f.currentOI), detail: f && `${pct(f.oiDeviationPct)} against its 90-day average` },
        { label: 'Funding rate', value: f && fundingRate(f.currentFundingRate), detail: f && funding(f.currentFundingRate) },
        keyFigure('Fed funds', cut(s.upper), percent2, 'points', 2),
        keyFigure('10-year yield', cut(s.ten), percent2, 'points', 2),
        keyFigure('CPI inflation', cut(s.cpi), percent, 'points', 1),
      ]}
    >
      <Group title="The mood" nav="Mood">
        <Tile tone="plum" className="sm:col-span-2 xl:col-span-4">
          {feeling == null ? (
            <Waiting state={mood.isError ? 'error' : 'loading'} height={230} />
          ) : (
            <div className="grid items-center gap-x-10 gap-y-7 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <div className="flex flex-col items-center text-center">
                <h2 className="text-sm text-white/80">Fear and greed</h2>
                <ScoreDial score={feeling} zones={MOODS} name="Fear and greed" className="mt-4 max-w-[290px]" />
                <p className="mt-4 max-w-[40ch] text-[13px] leading-relaxed text-white/80">Extreme fear has often marked good times to buy. Extreme greed has often come before a top.</p>
              </div>
              <div>
                <div className="mb-4 flex flex-wrap gap-x-9 gap-y-3">
                  <Figure label="30-day low" value={String(Math.min(...month))} />
                  <Figure label="30-day average" value={(month.reduce((a, b) => a + b, 0) / month.length).toFixed(0)} />
                  <Figure label="30-day high" value={String(Math.max(...month))} />
                </div>
                <TimeChart lines={[{ name: 'Fear and greed', data: moods, kind: 'area', color: TONES.plum.accent }]} label={`Fear and greed ${over}`} format={(v) => v.toFixed(0)} height={190} />
                <p className="mt-2 text-xs text-white/65">Source: Alternative.me</p>
              </div>
            </div>
          )}
        </Tile>
      </Group>

      <Group title="What the fundamentals say" nav="Score" grid="">
        <ScoreTile
          tone="violet"
          name="Fundamental score"
          score={score?.totalScore ?? null}
          note={score && score.indicatorCount < 9 ? `Only ${score.indicatorCount} of its 9 inputs have loaded.` : 'Nine inputs, each scored by a fixed rule.'}
          inputs={
            score
              ? [
                  { label: 'Fear and greed', score: score.fearGreedScore, weight: '15%' },
                  { label: 'Open interest', score: score.oiScore, weight: '12%' },
                  { label: 'Funding rate', score: score.fundingRateScore, weight: '12%' },
                  { label: 'Fed funds rate', score: score.fedFundsScore, weight: '15%' },
                  { label: 'CPI inflation', score: score.cpiScore, weight: '8%' },
                  { label: 'PCE inflation', score: score.pceScore, weight: '10%' },
                  { label: 'Money supply growth', score: score.m2Score, weight: '10%' },
                  { label: '10-year yield', score: score.tenYearScore, weight: '10%' },
                  { label: 'Broad dollar index', score: score.dxyScore, weight: '8%' },
                ]
              : []
          }
        />
      </Group>

      <Group title="Futures">
        <ChartTile
          className="sm:col-span-2 xl:col-span-3"
          tone="navy"
          state={futuresState}
          label="Open interest"
          value={f ? shortDollars(f.currentOI) : undefined}
          detail={f && `${f.oiDeviationPct > 20 ? '▲ Borrowing is high: ' : ''}${pct(f.oiDeviationPct)} against its 90-day average`}
          stats={f ? [{ label: '90-day average', value: shortDollars(f.oi90dMA) }] : []}
          lines={[
            { name: 'Open interest', data: interest.held, color: '#ffffff', bold: true },
            { name: '90-day average', data: interest.average, color: '#f0a93c', dashed: true },
          ]}
          chartLabel="Bitcoin held in open futures bets"
          height={210}
          format={(v) => `${Math.round(v).toLocaleString('en-GB')} BTC`}
          axis={(v) => `${v / 1000}k`}
          note="The chart counts bitcoin held in open futures bets, over the 100 days the exchange gives out. A pile-up makes sharp moves likelier."
          source="Bybit, or Binance when Bybit is unavailable"
        />
        <Tile tone={f && f.currentFundingRate >= 0.0005 ? 'ember' : 'ocean'} className="sm:col-span-2 xl:col-span-1">
          {f ? (
            <>
              <Figure big heading label="Funding rate" value={fundingRate(f.currentFundingRate)} detail={funding(f.currentFundingRate)} />
              <div className="mt-8" aria-hidden>
                <div className="relative h-3 rounded-full bg-linear-to-r from-[#6aabff] via-white/25 to-[#ff8d5e]">
                  <span className="absolute top-1/2 size-5 -translate-1/2 rounded-full border-[3px] border-[#0c1424] bg-white" style={{ left: `${Math.max(3, Math.min(97, 50 + (f.currentFundingRate / 0.001) * 50))}%` }} />
                </div>
                <div className="mt-2.5 flex justify-between text-xs text-white/70 tabular-nums"><span>−0.1%</span><span>0%</span><span>+0.1%</span></div>
              </div>
              <div className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
                <Figure label="Over a year" value={pct(f.annualisedFundingRate)} />
                <Figure label="Next payment" value={untilThen(f.nextFundingTime)} />
              </div>
              <p className="mt-auto pt-4 text-xs leading-relaxed text-white/75">Paid every 8 hours between buyers and sellers of futures.</p>
            </>
          ) : (
            <Waiting state={futuresState} height={260} />
          )}
        </Tile>
      </Group>

      <Group title="The economy" nav="Economy">
        <Tile tone="steel" className="sm:col-span-2 xl:col-span-4">
          {m ? (
            <>
              <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 xl:grid-cols-6">
                <Figure label="Fed funds rate" value={`${m.fedFundsLower.toFixed(2)} to ${percent2(m.fedFundsUpper)}`} detail="Target range" />
                <Figure label="CPI inflation" value={percent(m.cpiYoY)} detail={`${monthYear(m.cpiDate)}, ${target(m.cpiYoY)}`} />
                <Figure label="PCE inflation" value={percent(m.pceYoY)} detail={`${monthYear(m.pceDate)}, ${target(m.pceYoY)}`} />
                <Figure label="Money supply (M2)" value={shortDollars(m.m2Billions * 1e9)} detail={`${monthYear(m.m2Date)}, ${pct(m.m2YoY)} on the year`} />
                <Figure label="10-year yield" value={percent2(m.tenYearYield)} detail={shortDate(m.tenYearDate)} />
                <Figure label="Broad dollar index" value={m.dxy.toFixed(2)} detail={shortDate(m.dxyDate)} />
              </div>
              <p className="mt-4 text-xs text-white/65">Source: FRED, checked every six hours</p>
            </>
          ) : (
            <Waiting state={macro.isError ? 'error' : 'loading'} height={90} />
          )}
        </Tile>
        <ChartTile
          className="sm:col-span-2"
          tone="violet"
          state={state}
          label="Fed funds rate, top of the range"
          value={fed && percent2(fed.upper)}
          detail={meeting && `Next decision ${shortDate(meeting.date)}, ${wait === 0 ? 'today' : `in ${wait} days`}`}
          lines={[{ name: 'Fed funds', data: cut(s.upper), kind: 'step' }]}
          format={percent2}
          axis={axisPercent}
          source="FRED"
          sourceHref="https://fred.stlouisfed.org/series/DFEDTARU"
        />
        <ChartTile
          className="sm:col-span-2"
          tone="ember"
          state={state}
          label="US 10-year yield"
          value={ten == null ? undefined : percent2(ten)}
          detail={tenMove == null ? undefined : `${tenMove < 0 ? '−' : '+'}${Math.abs(tenMove).toFixed(2)} points over 90 days`}
          lines={[{ name: '10-year yield', data: cut(s.ten) }]}
          marks={[{ y: 5, label: 'High, 5%' }, { y: 3, label: 'Neutral, 3%' }]}
          format={percent2}
          axis={axisPercent}
          note="A high yield on safe bonds makes Bitcoin, which pays nothing, harder to hold."
          source="FRED"
          sourceHref="https://fred.stlouisfed.org/series/DGS10"
        />
        <ChartTile
          className="sm:col-span-2"
          tone="gold"
          state={state}
          label="CPI inflation"
          value={latest(s.cpi) && percent(latest(s.cpi)!.value)}
          stats={latest(s.pce) ? [{ label: 'PCE inflation', value: percent(latest(s.pce)!.value) }] : []}
          lines={[{ name: 'CPI', data: cut(s.cpi), color: '#f0a93c', bold: true }, { name: 'PCE', data: cut(s.pce), color: '#6aabff' }]}
          marks={[{ y: 2, label: 'Fed target, 2%' }]}
          zero
          height={250}
          format={percent}
          axis={axisPercent}
          note="Change in prices on a year earlier."
          source="FRED"
          sourceHref="https://fred.stlouisfed.org/series/CPIAUCSL"
        />
        <ChartTile
          className="sm:col-span-2"
          tone="ocean"
          state={state}
          label="Money supply growth (M2)"
          value={latest(s.m2) && pct(latest(s.m2)!.value)}
          detail="On a year earlier"
          lines={[{ name: 'M2 growth', data: cut(s.m2), kind: 'area', color: '#86c4ff' }]}
          span={s.cpi.length ? [cut(s.btc)[0]?.date ?? s.cpi[0].date, today] : undefined}
          gutter={50}
          height={130}
          format={pct}
          axis={axisPercent}
          second={{ label: 'Bitcoin price', lines: [{ name: 'Bitcoin', data: cut(s.btc), color: '#ffb14d' }], format: (v) => dollars(Math.round(v)), axis: axisDollars, height: 120, log: true }}
          note="More money in the system has tended to help Bitcoin."
          source="FRED for M2, Yahoo Finance for Bitcoin"
          sourceHref="https://fred.stlouisfed.org/series/M2SL"
        />
      </Group>
    </TabPage>
  )
}
