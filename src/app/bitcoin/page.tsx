'use client'
import { useState, useMemo } from 'react'
import Link from 'next/link'
import { usePrice } from '@/hooks/usePrice'
import { useCandles } from '@/hooks/useCandles'
import { useHistoricalData } from '@/hooks/useHistoricalData'
import { useExtendedHistory } from '@/hooks/useExtendedHistory'
import { useDominance } from '@/hooks/useDominance'
import { useTechnicalIndicators } from '@/hooks/useTechnicalIndicators'
import { useFearGreed } from '@/hooks/useFearGreed'
import { useFundamentalData } from '@/hooks/useFundamentalData'
import { useMacroData } from '@/hooks/useMacroData'
import { useCompositeScore } from '@/hooks/useCompositeScore'
import { useOnChainScore } from '@/hooks/useOnChainScore'
import { SignalSummaryPanel } from '@/components/dashboard/SignalSummaryPanel'
import { AllocationPanel } from '@/components/dashboard/AllocationPanel'
import { KeyAlerts } from '@/components/dashboard/KeyAlerts'
import { SecondaryInfoBar } from '@/components/dashboard/SecondaryInfoBar'
import { BacktestPanel } from '@/components/backtest/BacktestPanel'
import { PriceChart } from '@/components/charts/price/PriceChart'
import { calcFundamentalScore } from '@/lib/calc/fundamental-scores'
import { drawdown } from '@/lib/calc/returns'
import { calcRSI } from '@/lib/calc/rsi'
import { calcStochRSI } from '@/lib/calc/stochastic-rsi'
import { calcSMA } from '@/lib/calc/sma'
import { getPiCycleGap } from '@/lib/calc/technical-scores'
import { sentence } from '@/lib/format'
import type { BacktestPeriod } from '@/hooks/useBacktest'
import type { AlertInputs } from '@/lib/alerts'
import type { TimeInterval } from '@/lib/types'
import { scoreLabel } from '@/lib/calc/score-label'
import { formatLevel, INSTRUMENT_BY_ID } from '@/lib/markets/instruments'
import { buttonClass } from '@/components/home/ui'
import { dated, dollars, latest, ridge, shortDollars, yearsAgo } from '@/components/look/series'
import { keyFigure } from '@/components/look/KeyFigures'
import { Group, TabPage } from '@/components/look/TabPage'
import { pct, Tile, Waiting } from '@/components/look/tiles'
import { useSpan } from '@/components/look/useSpan'
import { useMarketHistory } from '@/hooks/useMarketHistory'

const PERIODS: BacktestPeriod[] = ['1Y', '3Y', '5Y', 'All']

export default function DashboardHome() {
  const [chartInterval, setChartInterval] = useState<TimeInterval>('1d')
  const [press, setPress] = useState(0)
  const { cut, over, control, picked } = useSpan('overview', PERIODS, '3Y')

  // ── Data hooks ──────────────────────────────────────────────────
  const { price, changePercent } = usePrice()
  const { candles, shown, isError: candlesFailed } = useCandles(chartInterval)
  const { data: history } = useMarketHistory()
  // Scores and alerts are always computed from daily candles — the chart's
  // display interval must never change the conviction read or the alert set
  const { candles: dailyCandles } = useCandles('1d')
  const { candles: historyCandles } = useHistoricalData()
  const { candles: extendedCandles } = useExtendedHistory()
  const { data: dominanceData } = useDominance()
  const { current: fgCurrent, history: moods } = useFearGreed()
  const { data: fundData } = useFundamentalData()
  const { data: macroData } = useMacroData()

  const dominancePct = dominanceData?.dominance ?? null

  // ── Scores ───────────────────────────────────────────────────────
  const taScore = useTechnicalIndicators(dailyCandles, historyCandles, dominancePct)

  const fundamentalScore = useMemo(() => {
    // No score without real leverage data — zeroed-out OI/funding inputs
    // would read as a mild buy signal
    if (!fgCurrent || !fundData) return null
    return calcFundamentalScore({
      fearGreed: parseInt(fgCurrent.value, 10),
      oiValue: fundData.currentOI,
      oi90dMA: fundData.oi90dMA,
      fundingRate: fundData.currentFundingRate,
      fedFunds: macroData?.fedFundsUpper ?? null,
      cpiYoY: macroData?.cpiYoY ?? null,
      pceYoY: macroData?.pceYoY ?? null,
      m2YoY: macroData?.m2YoY ?? null,
      tenYearYield: macroData?.tenYearYield ?? null,
      dxy: macroData?.dxy ?? null,
    })
  }, [fgCurrent, fundData, macroData])

  const onChainScore = useOnChainScore()
  const overallScore = useCompositeScore(taScore, fundamentalScore, onChainScore)

  // ── Alert inputs (daily candles only — never the chart's interval) ──
  const alertInputs = useMemo((): AlertInputs => {
    const inputs: AlertInputs = {}

    if (dailyCandles.length > 0) {
      inputs.price = dailyCandles[dailyCandles.length - 1].close

      const rsiData = calcRSI(dailyCandles)
      if (rsiData.length > 0) inputs.rsi = rsiData[rsiData.length - 1].value

      const stochData = calcStochRSI(dailyCandles)
      if (stochData.length > 0) inputs.stochRsiK = stochData[stochData.length - 1].k

      const sma200 = calcSMA(dailyCandles, 200)
      if (sma200.length > 0) inputs.ma200 = sma200[sma200.length - 1].value

      const sma50 = calcSMA(dailyCandles, 50)
      if (sma50.length > 0) inputs.ma50 = sma50[sma50.length - 1].value
    }

    const piData = historyCandles.length >= 350 ? historyCandles : dailyCandles
    if (piData.length >= 350) {
      const piCycle = getPiCycleGap(piData)
      inputs.piCycleGapPct = piCycle?.gapPct ?? null
    }

    if (fgCurrent) {
      inputs.fearGreed = parseInt(fgCurrent.value, 10)
      inputs.fearGreedLabel = fgCurrent.value_classification
    }

    if (fundData) {
      inputs.fundingRate = fundData.currentFundingRate
      inputs.oiDeviationPct = fundData.oiDeviationPct
    }

    return inputs
  }, [dailyCandles, historyCandles, fgCurrent, fundData])

  const peak = useMemo(() => Math.max(0, ...extendedCandles.map((c) => c.close), ...dailyCandles.map((c) => c.close)), [extendedCandles, dailyCandles])
  const ridges = useMemo(() => {
    if (!history) return null
    const names = { btc: 'Bitcoin', eth: 'Ether', sol: 'Solana', gold: 'Gold', ixic: 'Nasdaq' } as const
    return (Object.keys(names) as Array<keyof typeof names>).flatMap((id) => {
      const data = history.markets[id]?.map(([date, value]) => ({ date, value }))
      return data ? [ridge(names[id], data, (v) => formatLevel(INSTRUMENT_BY_ID[id], v), 30, yearsAgo(1))] : []
    })
  }, [history])
  // Where the price stands against its peak so far and its 200-day average
  const stands = useMemo(() => {
    const close = new Map(extendedCandles.map((c) => [c.time, c.close]))
    return {
      price: dated(extendedCandles, (c) => c.close),
      below: dated(drawdown(extendedCandles), (d) => d.value),
      average: dated(calcSMA(extendedCandles, 200), (d) => (close.get(d.time)! / d.value - 1) * 100),
    }
  }, [extendedCandles])
  const zone = overallScore && scoreLabel(overallScore.totalScore).label.toLowerCase()

  return (
    <TabPage
      tab="overview"
      title="Bitcoin"
      lead={
        price > 0
          ? `Bitcoin is ${dollars(price)}, ${Math.abs(changePercent) < 0.05 ? 'unchanged' : `${changePercent > 0 ? 'up' : 'down'} ${Math.abs(changePercent).toFixed(1)}%`} in 24 hours${peak > price ? ` and ${((1 - price / peak) * 100).toFixed(0)}% below its highest close` : ''}.${zone ? ` The overall score is ${Math.round(overallScore.totalScore)} out of 100: ${zone}.` : ''}`
          : 'The price, the scores and what they suggest.'
      }
      ridges={ridges}
      years={1}
      caption="Teal is higher than a month ago, orange lower."
      span={{
        ...control,
        onChange: (v) => {
          control.onChange(v)
          setPress((n) => n + 1)
          // Hourly candles only go back weeks
          if (chartInterval === '1h' || chartInterval === '4h') setChartInterval('1d')
        },
      }}
      figuresNote={`Change ${over}.`}
      figures={[
        { ...keyFigure('Price', cut(stands.price), dollars), value: price > 0 ? dollars(Math.round(price)) : undefined, detail: price > 0 ? `${pct(changePercent)} in 24 hours` : undefined },
        { label: 'From its peak', value: latest(stands.below) && pct(latest(stands.below)!.value, 0), series: cut(stands.below), detail: peak ? `Highest close ${dollars(Math.round(peak))}` : undefined },
        { label: 'Against 200 days', value: latest(stands.average) && pct(latest(stands.average)!.value), series: cut(stands.average), detail: 'Its 200-day average' },
        { ...keyFigure('Fear and greed', cut(moods), (v) => v.toFixed(0), 'points', 0), detail: fgCurrent && sentence(fgCurrent.value_classification) },
        { label: 'Share of all crypto', value: dominancePct == null ? undefined : `${dominancePct.toFixed(1)}%`, detail: dominancePct == null ? undefined : dominancePct > 55 ? 'Bitcoin leads' : dominancePct < 45 ? 'Altcoins lead' : 'Mixed' },
        { label: 'Open futures bets', value: fundData && shortDollars(fundData.currentOI), detail: fundData && `${pct(fundData.oiDeviationPct)} against its 90-day average` },
      ]}
    >
      <Group title="Buy or sell?" grid="">
        <SignalSummaryPanel taScore={taScore} fundamentalScore={fundamentalScore} overallScore={overallScore} onChainScore={onChainScore} />
      </Group>

      <Group title="How much to hold" nav="How much" grid="">
        <AllocationPanel overallScore={overallScore?.totalScore ?? null} tenYearYield={macroData?.tenYearYield ?? null} />
      </Group>

      <Group title="Alerts" grid="">
        <KeyAlerts inputs={alertInputs} />
      </Group>

      <Group title="Price" grid="" aside={<Link href="/bitcoin/technical" className={buttonClass}>All the technical charts</Link>}>
        <Tile tone="navy">
          {candles.length > 0 ? <PriceChart candles={candles} shown={shown} interval={chartInterval} onIntervalChange={setChartInterval} years={picked ?? 3} press={press} /> : <Waiting state={candlesFailed ? 'error' : 'loading'} height={680} />}
        </Tile>
      </Group>

      <Group title="Rules against holding" nav="Rules tested" grid="" note={`What following a moving-average rule would have made ${over}.`}>
        <BacktestPanel period={control.value as BacktestPeriod} />
      </Group>

      <Group title="The network now" nav="Network" grid="">
        <SecondaryInfoBar />
      </Group>
    </TabPage>
  )
}
