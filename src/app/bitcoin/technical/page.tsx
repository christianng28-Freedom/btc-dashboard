'use client'
import { useState, useMemo } from 'react'
import { useCandles } from '@/hooks/useCandles'
import { useHistoricalData } from '@/hooks/useHistoricalData'
import { useExtendedHistory } from '@/hooks/useExtendedHistory'
import { useDominance } from '@/hooks/useDominance'
import { useTechnicalIndicators } from '@/hooks/useTechnicalIndicators'
import { LongAverage, PiCycle, Rainbow, TwoYearAverage } from '@/components/charts/CycleCharts'
import { PriceChart } from '@/components/charts/price/PriceChart'
import { RelativeStrength } from '@/components/charts/RelativeStrength'
import { keyFigure } from '@/components/look/KeyFigures'
import { dated, dollars, latest, ridge, yearsAgo } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import { ChartTile, pct, type State, Tile, Waiting } from '@/components/look/tiles'
import { useSpan } from '@/components/look/useSpan'
import { HalvingCountdown } from '@/components/widgets/HalvingCountdown'
import { ScoreTile } from '@/components/dashboard/ScoreScale'
import type { TimeInterval } from '@/lib/types'
import { drawdown, volatility } from '@/lib/calc/returns'
import { calcRSI } from '@/lib/calc/rsi'
import { calcMACD } from '@/lib/calc/macd'
import { calcStochRSI } from '@/lib/calc/stochastic-rsi'
import { calcSMA } from '@/lib/calc/sma'

const UNITS: Record<TimeInterval, string> = { '1h': '1-hour', '4h': '4-hour', '1d': 'daily', '1w': 'weekly' }

export default function TechnicalPage() {
  const [interval, setIntervalState] = useState<TimeInterval>('1d')
  const [press, setPress] = useState(0)
  const { cut, over, control, picked } = useSpan('technical', ['1Y', '2Y', '4Y', 'All'], 'All')

  const { candles, shown, isError } = useCandles(interval)
  // Score is always computed from daily candles, independent of the chart interval
  const { candles: dailyCandles } = useCandles('1d')
  const { candles: historyCandles, isError: historyFailed } = useHistoricalData()
  const { candles: extendedCandles, isError: extendedFailed } = useExtendedHistory()
  const { data: dominanceData } = useDominance()

  const dominancePct = dominanceData?.dominance ?? null

  const score = useTechnicalIndicators(dailyCandles, historyCandles, dominancePct)

  // The four readings behind the tiles, on the candles the chart is showing
  const readings = useMemo(() => {
    const stamp = (t: number) => new Date(t * 1000).toISOString()
    const recent = <T,>(rows: T[]) => rows.slice(-120)
    const [sma50, sma200] = [calcSMA(candles, 50), calcSMA(candles, 200)]
    const slow = new Map(sma200.map((d) => [d.time, d.value]))
    return {
      rsi: recent(calcRSI(candles)).map((d) => ({ date: stamp(d.time), value: d.value })),
      macd: recent(calcMACD(candles)).map((d) => ({ date: stamp(d.time), value: d.histogram })),
      stoch: recent(calcStochRSI(candles)).map((d) => ({ date: stamp(d.time), value: d.k })),
      gap: recent(sma50.flatMap((d) => (slow.has(d.time) ? [{ date: stamp(d.time), value: (d.value / slow.get(d.time)! - 1) * 100 }] : []))),
    }
  }, [candles])

  const long = extendedCandles.length > historyCandles.length ? extendedCandles : historyCandles
  const longState: State = long.length ? 'ready' : extendedFailed && historyFailed ? 'error' : 'loading'
  const state: State = candles.length ? 'ready' : isError ? 'error' : 'loading'
  const [rsi, macd, stoch, gap] = [readings.rsi, readings.macd, readings.stoch, readings.gap].map((d) => latest(d)?.value)
  const unit = UNITS[shown]

  const ridges = useMemo(() => {
    if (!long.length) return null
    const from = yearsAgo(2)
    const average = (days: number) => dated(calcSMA(long, days), (d) => d.value)
    return [
      ridge('Price', dated(long, (c) => c.close), dollars, 30, from),
      ridge('50-day average', average(50), dollars, 30, from),
      ridge('200-day average', average(200), dollars, 30, from),
      ridge('200-week average', average(1400), dollars, 30, from),
    ].map((r) => ({ ...r, value: r.value.replace(/\.\d+$/, '') }))
  }, [long])

  // How far the price is from each average, and how wildly it moves
  const stands = useMemo(() => {
    const close = new Map(long.map((c) => [c.time, c.close]))
    const against = (days: number) => {
      const average = calcSMA(long, days)
      return { gap: dated(average, (d) => (close.get(d.time)! / d.value - 1) * 100), level: average.at(-1)?.value }
    }
    return { price: dated(long, (c) => c.close), averages: [['50 days', against(50)], ['200 days', against(200)], ['200 weeks', against(1400)]] as const, swings: dated(volatility(long, 30), (d) => d.value), below: dated(drawdown(long), (d) => d.value), peak: Math.max(0, ...long.map((c) => c.close)) }
  }, [long])

  const daily = dailyCandles[dailyCandles.length - 1]?.close
  const ma200 = useMemo(() => calcSMA(dailyCandles, 200).at(-1)?.value, [dailyCandles])

  return (
    <TabPage
      tab="technical"
      title="Technical"
      lead={
        score && daily && ma200
          ? `Bitcoin is ${Math.abs((daily / ma200 - 1) * 100).toFixed(0)}% ${daily < ma200 ? 'below' : 'above'} its 200-day average. The technical score is ${Math.round(score.totalScore)} out of 100: ${score.label.toLowerCase()}.`
          : 'Price, momentum and where Bitcoin sits in its cycle.'
      }
      ridges={ridges}
      years={2}
      caption="Teal is higher than a month ago, orange lower."
      span={{
        ...control,
        onChange: (v) => {
          control.onChange(v)
          setPress((n) => n + 1)
          // Hourly candles only go back weeks
          if (interval === '1h' || interval === '4h') setIntervalState('1d')
        },
      }}
      figuresNote={`Change ${over}.`}
      figures={[
        keyFigure('Price', cut(stands.price), (v) => dollars(Math.round(v))),
        ...stands.averages.map(([name, { gap, level }]) => ({
          label: `Against ${name}`,
          value: latest(gap) && pct(latest(gap)!.value, 0),
          series: cut(gap),
          detail: level ? `Average ${dollars(Math.round(level))}` : undefined,
        })),
        { label: 'From its peak', value: latest(stands.below) && pct(latest(stands.below)!.value, 0), series: cut(stands.below), detail: stands.peak ? `Highest close ${dollars(Math.round(stands.peak))}` : undefined },
        { label: 'Volatility, 30 days', value: latest(stands.swings) && `${latest(stands.swings)!.value.toFixed(0)}%`, series: cut(stands.swings), detail: 'As a yearly figure' },
      ]}
    >
      <Group title="Momentum" note={`Worked out from the ${unit} candles in the chart below.`}>
        <ChartTile
          tone="violet" state={state} label="RSI" value={rsi?.toFixed(1)}
          detail={rsi == null ? undefined : rsi > 70 ? '▲ Overbought' : rsi < 30 ? '▼ Oversold' : rsi >= 45 ? 'Neutral, leaning up' : 'Neutral, leaning down'}
          lines={[{ name: 'RSI', data: readings.rsi }]} height={96} bare format={(v) => v.toFixed(1)} marks={[{ y: 70, label: '' }, { y: 30, label: ' ' }]}
          note="Over 70 is overbought and under 30 oversold. The middle turns at 45."
        />
        <ChartTile
          tone="navy" state={state} label="MACD" value={macd == null ? undefined : `${macd < 0 ? '−' : '+'}${Math.round(Math.abs(macd)).toLocaleString('en-GB')}`}
          detail={macd == null ? undefined : macd >= 0 ? '▲ Momentum is up' : '▼ Momentum is down'}
          lines={[{ name: 'Histogram', data: readings.macd, kind: 'bars' }]} height={96} bare format={(v) => v.toFixed(0)}
          note="Crossing above zero is taken as a buy signal, and below it as a sell signal."
        />
        <ChartTile
          tone="ocean" state={state} label="Stochastic RSI" value={stoch?.toFixed(1)}
          detail={stoch == null ? undefined : stoch > 80 ? '▲ Overbought' : stoch < 20 ? '▼ Oversold' : 'Neutral'}
          lines={[{ name: '%K', data: readings.stoch }]} height={96} bare format={(v) => v.toFixed(1)} marks={[{ y: 80, label: '' }, { y: 20, label: ' ' }]}
          note="A faster RSI. Over 80 is overbought and under 20 oversold."
        />
        <ChartTile
          tone={gap != null && gap >= 0 ? 'teal' : 'ember'} state={gap == null && state === 'ready' ? 'ready' : state} label="50 against 200 average" value={gap == null ? 'n/a' : pct(gap)}
          detail={gap == null ? 'Needs 200 candles' : gap >= 0 ? '▲ Golden cross: 50 above 200' : '▼ Death cross: 50 below 200'}
          lines={gap == null ? undefined : [{ name: 'Gap', data: readings.gap, kind: 'area' }]} height={96} bare format={(v) => pct(v)} marks={[{ y: 0, label: '' }]}
          note="The 50 average crossing above the 200 is a golden cross. Below it is a death cross."
        />
      </Group>

      <Group title="Price" grid="" note="Drag the strip to move through time, or pull its edges to zoom. Teal is where the 50 average is above the 200, orange below.">
        <Tile tone="navy">
          {state === 'ready' ? (
            <PriceChart candles={candles} shown={shown} interval={interval} onIntervalChange={setIntervalState} years={picked} press={press} studies />
          ) : (
            <Waiting state={state} height={800} />
          )}
        </Tile>
      </Group>

      <Group title="What the technicals say" nav="Score" grid="">
        <ScoreTile
          tone="violet"
          name="Technical score"
          score={score?.totalScore ?? null}
          note="Eight inputs, always worked out from daily candles, whatever the chart shows."
          inputs={
            score
              ? [
                  { label: 'RSI, 14 days', score: score.rsiScore, weight: '15%' },
                  { label: 'MACD histogram', score: score.macdScore, weight: '10%' },
                  { label: 'Against the 200-day average', score: score.priceVsMA200Score, weight: '15%' },
                  { label: 'Bollinger band position', score: score.bollingerScore, weight: '10%' },
                  { label: 'Stochastic RSI', score: score.stochRsiScore, weight: '10%' },
                  { label: 'Pi Cycle gap', score: score.piCycleScore, weight: '15%' },
                  { label: 'Two-year average', score: score.twoYearMAScore, weight: '10%' },
                  { label: 'Bitcoin’s share of crypto', score: score.dominanceScore, weight: '15%' },
                ]
              : []
          }
        />
      </Group>

      <Group title="Where we are in the cycle" nav="Cycle">
        <PiCycle candles={long} cut={cut} state={longState} className="sm:col-span-2" />
        <TwoYearAverage candles={long} cut={cut} state={longState} className="sm:col-span-2" />
        <Rainbow candles={long} cut={cut} state={longState} className="sm:col-span-2 xl:col-span-4" />
        <LongAverage candles={long} cut={cut} state={longState} className="sm:col-span-2 xl:col-span-4" />
        <HalvingCountdown candles={long} />
      </Group>

      <Group title="Against other assets" nav="Other assets">
        <RelativeStrength cut={cut} />
      </Group>
    </TabPage>
  )
}
