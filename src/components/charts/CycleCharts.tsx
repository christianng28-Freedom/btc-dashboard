'use client'
import { useMemo } from 'react'
import { candleDate, dated, dollars, every, shortDollars } from '@/components/look/series'
import { ChartTile, type State } from '@/components/look/tiles'
import type { Ribbon } from '@/components/look/TimeChart'
import type { Cut } from '@/components/look/useSpan'
import { calcMAHeatmap, calcPiCycle, calcRainbowBands, calcTwoYearMA, getRainbowBandIndex, RAINBOW } from '@/lib/calc/technical-scores'
import { PI_CYCLE_TOP_DATES } from '@/lib/constants'
import type { OHLCV } from '@/lib/types'

interface Props {
  candles: OHLCV[]
  /** Trims a series to the tab's date range. */
  cut: Cut
  state: State
  className?: string
}

const PI_SOURCE = 'https://charts.checkonchain.com/btconchain/pricing/pricing_picycleindicator/pricing_picycleindicator_light.html'

/** Two averages that crossed at each past top, and the gap between them. */
export function PiCycle({ candles, cut, state, className }: Props) {
  const all = useMemo(() => calcPiCycle(candles), [candles])
  const { lines, gap } = useMemo(() => {
    return {
      lines: [
        { name: 'Price', data: cut(dated(all, (d) => d.price)), color: '#ffffff' },
        { name: '111-day', data: cut(dated(all, (d) => d.ma111)), color: '#6aabff', bold: true },
        { name: '350-day ×2', data: cut(dated(all, (d) => d.ma350x2)), color: '#f0a93c', bold: true },
      ],
      gap: cut(dated(all, (d) => ((d.ma350x2 - d.ma111) / d.ma350x2) * 100)),
    }
  }, [all, cut])
  const now = all.length ? ((all[all.length - 1].ma350x2 - all[all.length - 1].ma111) / all[all.length - 1].ma350x2) * 100 : null
  return (
    <ChartTile
      className={className}
      tone="violet"
      state={state}
      label="Pi Cycle top signal"
      value={now == null ? undefined : `${now.toFixed(1)}% apart`}
      detail={now == null ? undefined : now <= 0 ? '▲ The lines have crossed, as at past tops' : now <= 5 ? '◆ The lines are about to cross' : now <= 20 ? '◆ The lines are getting closer' : '✓ No sign of a top'}
      lines={lines}
      log
      height={230}
      gutter={56}
      format={dollars}
      axis={shortDollars}
      events={PI_CYCLE_TOP_DATES.map((date) => ({ date, label: `${date.slice(0, 4)} top` }))}
      second={{ label: 'Gap between the two averages', lines: [{ name: 'Gap', data: gap, kind: 'area', color: '#c3b4ff' }], format: (v) => `${v.toFixed(0)}%`, height: 110 }}
      note="When the 111-day average has risen above twice the 350-day average, a cycle top has been days away."
      source="Yahoo Finance prices. CheckOnChain has its own version"
      sourceHref={PI_SOURCE}
    />
  )
}

/** Between the two-year average, where past lows came, and five times it, where past highs came. */
export function TwoYearAverage({ candles, cut, state, className }: Props) {
  const data = useMemo(() => calcTwoYearMA(candles), [candles])
  const lines = useMemo(
    () => [
      { name: 'Price', data: cut(dated(data, (d) => d.price)), color: '#ffffff' },
      { name: '2-year', data: cut(dated(data, (d) => d.ma730)), color: '#45b8a6', bold: true },
      { name: '2-year ×5', data: cut(dated(data, (d) => d.ma730x5)), color: '#e88a62', bold: true },
    ],
    [data, cut],
  )
  const last = data[data.length - 1]
  const at = last && ((last.price - last.ma730) / (last.ma730x5 - last.ma730)) * 100
  return (
    <ChartTile
      className={className}
      tone="navy"
      state={state}
      label="Two-year average"
      value={last && (at < 0 ? `${((1 - last.price / last.ma730) * 100).toFixed(0)}% under it` : at > 100 ? 'Above the range' : `${at.toFixed(0)}% of the way up`)}
      detail={last && (at < 0 ? 'Under the lower line, where Bitcoin has been cheap' : at > 100 ? 'Above the upper line, where Bitcoin has been dear' : 'Between the lower line, cheap, and the upper line, dear')}
      stats={last ? [{ label: 'Lower line', value: dollars(Math.round(last.ma730)) }, { label: 'Upper line', value: dollars(Math.round(last.ma730x5)) }] : []}
      lines={lines}
      log
      height={400}
      format={dollars}
      axis={shortDollars}
      note="The lower line is the average price of the past two years. The upper line is five times that."
      source="Yahoo Finance"
    />
  )
}

/** Cheap to dear. The order carries the meaning, and every band is named beside the chart. */
const SPECTRUM = ['#2c56c9', '#2f7fdd', '#279fbf', '#2fae94', '#b7b45c', '#e6a43c', '#ea7a37', '#d64a38', '#8f2a48']

export function Rainbow({ candles, cut, state, className }: Props) {
  const { price, ribbons } = useMemo(() => {
    const weekly = every(candles, 7)
    const bands = calcRainbowBands(weekly)
    return {
      price: cut(dated(candles, (c) => c.close)),
      ribbons: RAINBOW.map(({ name, from, to }, i): Ribbon => ({
        name,
        color: SPECTRUM[i],
        opacity: 0.78,
        data: cut(bands.map((b) => ({ date: candleDate(b.time), lo: b.top4 * Math.max(from, 0.22), hi: b.top4 * Math.min(to, 8) }))),
      })).reverse(),
    }
  }, [candles, cut])
  const last = candles[candles.length - 1]
  const zone = last && RAINBOW[getRainbowBandIndex(last.close, last.time)].name
  return (
    <ChartTile
      className={className}
      tone="steel"
      state={state}
      label="Rainbow chart"
      value={zone}
      detail="Where the price sits against its long-run trend"
      lines={[{ name: 'Price', data: price, color: '#ffffff', bold: true }]}
      ribbons={ribbons}
      inside={zone}
      fit
      log
      height={380}
      format={dollars}
      axis={shortDollars}
      note="A trend fitted to all of Bitcoin’s history, with bands above and below it. The names are a long-running joke, not advice."
      source="Yahoo Finance"
    />
  )
}

const HEAT = [
  { name: 'Deep value', from: 0, to: 0.7, color: '#2c56c9' },
  { name: 'Undervalued', from: 0.7, to: 1, color: '#2f8fd0' },
  { name: 'Fair value', from: 1, to: 1.2, color: '#2fae94' },
  { name: 'Elevated', from: 1.2, to: 2, color: '#b7b45c' },
  { name: 'Overheated', from: 2, to: 3, color: '#e6943c' },
  { name: 'Extreme heat', from: 3, to: 99, color: '#d64a38' },
]

export function LongAverage({ candles, cut, state, className }: Props) {
  const data = useMemo(() => calcMAHeatmap(candles), [candles])
  const { lines, ribbons } = useMemo(() => {
    const weekly = every(data, 7)
    return {
      lines: [
        { name: 'Price', data: cut(dated(data, (d) => d.price)), color: '#ffffff', bold: true },
        { name: '200-week average', data: cut(dated(data, (d) => d.ma200w)), color: '#ffd07a', bold: true },
      ],
      ribbons: HEAT.map(({ name, from, to, color }): Ribbon => ({ name, color, opacity: 0.42, data: cut(weekly.map((d) => ({ date: candleDate(d.time), lo: d.ma200w * from, hi: d.ma200w * to }))) })),
    }
  }, [data, cut])
  const last = data[data.length - 1]
  const zone = last && HEAT.find((h) => last.price / last.ma200w < h.to)?.name
  return (
    <ChartTile
      className={className}
      tone="steel"
      state={state}
      label="Against the 200-week average"
      value={last && `${Math.abs(last.deviationPct).toFixed(1)}% ${last.deviationPct < 0 ? 'below' : 'above'}`}
      detail={zone}
      stats={last ? [{ label: '200-week average', value: dollars(Math.round(last.ma200w)) }] : []}
      lines={lines}
      ribbons={ribbons}
      inside={zone}
      log
      height={320}
      format={dollars}
      axis={shortDollars}
      note="The bands are fixed distances from the 200-week average, which Bitcoin has seldom spent long below."
      source="Yahoo Finance"
    />
  )
}
