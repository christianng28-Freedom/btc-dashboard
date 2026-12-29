'use client'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  AreaSeries, CandlestickSeries, createChart, HistogramSeries, LineSeries, LineStyle, PriceScaleMode,
  type IChartApi, type ISeriesApi, type SeriesType, type UTCTimestamp,
} from 'lightweight-charts'
import { Segmented } from '@/components/home/ui'
import { dollars, shortDollars } from '@/components/look/series'
import { pct } from '@/components/look/tiles'
import { useStoredState } from '@/hooks/useStoredState'
import { useWebSocket } from '@/hooks/useWebSocket'
import type { OHLCV, TimeInterval } from '@/lib/types'
import { chartTheme, DOWN, UP } from '../theme'
import { clock, dayMonth } from './dates'
import { average, AVERAGES, BANDS, bands, crosses, parseLines, parseStudy, STUDIES, study, type StudyName, UNIT, USUAL, type Values } from './lines'
import { Cloud, StudyLabels } from './marks'
import { createStore, type Store, useStore } from './store'
import { Strip } from './Strip'
import { ends, fit, lastYears, opening, sameDates, type Window } from './window'

const SIZES: { label: string; value: TimeInterval }[] = [
  { label: '1 hour', value: '1h' },
  { label: '4 hours', value: '4h' },
  { label: '1 day', value: '1d' },
  { label: '1 week', value: '1w' },
]
const KINDS = ['Candles', 'Line'] as const
type Kind = (typeof KINDS)[number]
const parseKind = (raw: unknown): Kind | null => KINDS.find((k) => k === raw) ?? null
const [FAST, SLOW] = ['sma50', 'sma200'].map((k) => AVERAGES.find((a) => a.key === k)!)
const WHOLE = { type: 'custom' as const, minMove: 1, formatter: (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 0 }) }
const THREE_YEARS = 3 * 366 * 86_400

const long = (i: TimeInterval) => i === '1d' || i === '1w'
const stamp = (time: number) => time as UTCTimestamp

/** When the candle a moment belongs to began. */
function began(seconds: number, size: TimeInterval): number {
  if (size === '1w') {
    const day = Math.floor(seconds / 86_400)
    return (day - ((day + 3) % 7)) * 86_400
  }
  const length = { '1h': 3600, '4h': 14_400, '1d': 86_400 }[size]
  return Math.floor(seconds / length) * length
}

interface Parts {
  chart: IChartApi
  candles: ISeriesApi<'Candlestick'>
  line: ISeriesApi<'Area'>
  volume: ISeriesApi<'Histogram'>
  cloud: Cloud
  over: ISeriesApi<'Line'>[]
  under: ISeriesApi<SeriesType>[]
  labels: StudyLabels | null
  drawn: { candles: OHLCV[]; size: TimeInterval; press: number } | null
  live: { time: number; open: number; high: number; low: number; at: number } | null
}

export interface PriceChartProps {
  candles: OHLCV[]
  /** The size of the candles given. */
  shown: TimeInterval
  /** The size asked for, which can still be loading. */
  interval: TimeInterval
  onIntervalChange: (i: TimeInterval) => void
  /** The tab's date range, once somebody has picked one. */
  years?: number
  /** Goes up by one each time a range is pressed, so the same range can be pressed again. */
  press?: number
  /** Whether RSI and the others can be shown under the price. */
  studies?: boolean
}

/**
 * Bitcoin's price: one chart, with any study as a second pane on the same dates.
 * The strip underneath holds the full history and sets what is in view.
 */
export function PriceChart({ candles, shown, interval, onIntervalChange, years, press = 0, studies = false }: PriceChartProps) {
  const box = useRef<HTMLDivElement>(null)
  const parts = useRef<Parts | null>(null)
  const [range] = useState(() => createStore<Window | null>(null, (a, b) => a === b || (!!a && !!b && a.from === b.from && a.to === b.to)))
  const [hover] = useState(() => createStore<number | null>(null))

  const [on, setOn] = useStoredState<string[]>('chart-lines', parseLines, USUAL)
  const [kind, setKind] = useStoredState<Kind>('chart-kind', parseKind, 'Candles')
  const [picked, setPicked] = useStoredState<StudyName>('chart-study', parseStudy, 'RSI')
  const [log, setLog] = useState<boolean | null>(null)
  // Twelve years of prices only read on a log scale, so long views start on one
  const far = useSyncExternalStore(range.subscribe, () => {
    const view = range.get()
    if (!view || !candles.length) return false
    const [a, b] = ends(view, candles.length)
    return candles[b].time - candles[a].time > THREE_YEARS
  }, () => false)
  const logged = log ?? far

  const fast = useMemo(() => average(candles, FAST), [candles])
  const slow = useMemo(() => average(candles, SLOW), [candles])
  const drawn = useMemo(
    () => AVERAGES.filter((a) => on.includes(a.key)).map((a) => ({ ...a, values: a === FAST ? fast : a === SLOW ? slow : average(candles, a) })),
    [candles, on, fast, slow],
  )
  const below = useMemo(() => (studies ? study(picked, candles) : null), [studies, picked, candles])

  const show = useCallback((next: Window) => parts.current?.chart.timeScale().setVisibleLogicalRange(next), [])

  // ── The chart itself ──
  useEffect(() => {
    const el = box.current
    if (!el) return
    const theme = chartTheme()
    const chart = createChart(el, {
      ...theme,
      autoSize: true,
      localization: { locale: 'en-GB', dateFormat: 'd MMM yyyy' },
      rightPriceScale: { borderVisible: false, entireTextOnly: true, scaleMargins: { top: 0.13, bottom: 0.16 } },
      timeScale: { borderVisible: false, secondsVisible: false, tickMarkMaxCharacterLength: 5, minBarSpacing: 0.05, enableConflation: true, lockVisibleTimeRangeOnResize: true },
      // The page scrolls past the chart. Sideways and pinch gestures are handled below
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: false, pinch: true },
    })
    const quiet = { priceLineVisible: false, lastValueVisible: false }
    const volume = chart.addSeries(HistogramSeries, { ...quiet, priceScaleId: 'volume', priceFormat: { type: 'volume' } })
    chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.86, bottom: 0 } })
    const price = chart.addSeries(CandlestickSeries, { priceFormat: WHOLE, upColor: UP, downColor: DOWN, borderVisible: false, wickUpColor: UP, wickDownColor: DOWN })
    const line = chart.addSeries(AreaSeries, { priceFormat: WHOLE, lineColor: '#fff', lineWidth: 2, topColor: 'rgba(255,255,255,0.26)', bottomColor: 'rgba(255,255,255,0)', visible: false })
    const cloud = new Cloud()
    price.attachPrimitive(cloud)
    const p: Parts = { chart, candles: price, line, volume, cloud, over: [], under: [], labels: null, drawn: null, live: null }
    parts.current = p

    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (r) range.set({ from: r.from, to: r.to }) })
    chart.subscribeCrosshairMove((e) => {
      const count = p.drawn?.candles.length ?? 0
      const at = e.point && e.logical != null && e.logical >= 0 && e.logical < count ? e.logical : null
      hover.set(at)
      p.labels?.point(at)
    })

    const wheel = (e: WheelEvent) => {
      const view = range.get()
      const count = p.drawn?.candles.length ?? 0
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY)
      if (!view || !count || !(sideways || e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      const width = view.to - view.from
      const plot = chart.timeScale().width()
      if (sideways) {
        const by = (e.deltaX / plot) * width
        show(fit({ from: view.from + by, to: view.to + by }, count))
      } else {
        const grow = Math.exp(Math.max(-40, Math.min(40, e.deltaY)) * 0.008)
        const share = Math.min(1, Math.max(0, (e.clientX - el.getBoundingClientRect().left) / plot))
        const still = view.from + width * share
        show(fit({ from: still - width * grow * share, to: still + width * grow * (1 - share) }, count))
      }
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', wheel)
      parts.current = null
      range.set(null)
      hover.set(null)
      chart.remove()
    }
  }, [range, hover, show])

  // ── Prices, and the dates in view ──
  useEffect(() => {
    const p = parts.current
    if (!p || !candles.length) return
    const was = p.drawn
    const view = range.get()
    if (was?.candles !== candles) {
      p.candles.setData(candles.map((c) => ({ time: stamp(c.time), open: c.open, high: c.high, low: c.low, close: c.close })))
      p.line.setData(candles.map((c) => ({ time: stamp(c.time), value: c.close })))
      p.volume.setData(candles.map((c) => ({ time: stamp(c.time), value: c.volume, color: c.close >= c.open ? `${UP}4d` : `${DOWN}4d` })))
      p.live = null
    }
    if (was?.size !== shown) p.chart.timeScale().applyOptions({ timeVisible: !long(shown) })
    p.drawn = { candles, size: shown, press }
    if (!was) show(years ? lastYears(candles, years) : opening(candles, shown))
    else if (was.press !== press && years) show(lastYears(candles, years))
    else if (was.size !== shown) show(view && long(was.size) && long(shown) ? sameDates(was.candles, view, candles) : opening(candles, shown))
  }, [candles, shown, press, years, range, show])

  // ── Averages, bands and the colour between the 50 and the 200 ──
  useEffect(() => {
    const p = parts.current
    if (!p || !candles.length) return
    const { chart } = p
    const add = (values: Values, color: string, width: 1 | 2, style = LineStyle.Solid) => {
      const s = chart.addSeries(LineSeries, { priceFormat: WHOLE, color, lineWidth: width, lineStyle: style, priceLineVisible: false, lastValueVisible: false, crosshairMarkerRadius: 3, crosshairMarkerBorderWidth: 0 })
      s.setData(values.flatMap((v, i) => (v === v ? [{ time: stamp(candles[i].time), value: v }] : [])))
      p.over.push(s)
    }
    for (const a of drawn) add(a.values, a.color, a === FAST || a === SLOW || drawn.length < 4 ? 2 : 1)
    if (on.includes(BANDS)) {
      const b = bands(candles)
      add(b.upper, 'rgba(201,211,232,0.7)', 1)
      add(b.lower, 'rgba(201,211,232,0.7)', 1)
    }
    const both = on.includes(FAST.key) && on.includes(SLOW.key)
    if (both) p.cloud.set(fast, slow, crosses(fast, slow), (at) => dayMonth(candles[at].time, true))
    else p.cloud.set([], [], [], () => '')
    return () => {
      // Gone already when the chart itself is being taken down
      if (parts.current !== p) return
      p.over.forEach((s) => chart.removeSeries(s))
      p.over = []
    }
  }, [candles, drawn, on, fast, slow])

  // ── RSI, MACD or Stochastic RSI underneath ──
  useEffect(() => {
    const p = parts.current
    if (!p || !below) return
    const { chart } = p
    const data = (values: Values) => values.flatMap((v, i) => (v === v ? [{ time: stamp(candles[i].time), value: v }] : []))
    const { zone } = below
    const shared = {
      priceLineVisible: false,
      lastValueVisible: false,
      // RSI runs from 0 to 100, so the scale stops there
      priceFormat: { type: 'custom' as const, formatter: (v: number) => (zone && (v > 100 || v < 0) ? '' : below.format(v).replace(/\.0$/, '')), minMove: 0.1 },
      ...(zone && {
        autoscaleInfoProvider: (original: () => { priceRange: { minValue: number; maxValue: number } | null } | null) => {
          const r = original()?.priceRange
          return { priceRange: { minValue: Math.min(zone.low - 6, r?.minValue ?? 0), maxValue: Math.max(zone.high + 6, r?.maxValue ?? 100) } }
        },
      }),
    }
    if (below.bars) {
      const s = chart.addSeries(HistogramSeries, shared, 1)
      s.setData(data(below.bars).map((d) => ({ ...d, color: d.value >= 0 ? `${UP}99` : `${DOWN}99` })))
      p.under.push(s)
    }
    for (const l of below.lines) {
      const s = chart.addSeries(LineSeries, { ...shared, color: l.color, lineWidth: 2, crosshairMarkerRadius: 3, crosshairMarkerBorderWidth: 0 }, 1)
      s.setData(data(l.values))
      p.under.push(s)
    }
    const first = p.under[p.under.length - below.lines.length]
    if (zone) for (const price of [zone.high, zone.low]) first.createPriceLine({ price, color: 'rgba(255,255,255,0.35)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' })
    const labels = new StudyLabels(below)
    first.attachPrimitive(labels)
    p.labels = labels
    first.priceScale().applyOptions({ scaleMargins: { top: 0.2, bottom: 0.06 } })
    const [top, bottom] = chart.panes()
    top.setStretchFactor(4)
    bottom.setStretchFactor(1.15)
    return () => {
      if (parts.current !== p) return
      p.under.forEach((s) => chart.removeSeries(s))
      p.under = []
      p.labels = null
    }
  }, [candles, below])

  useEffect(() => {
    parts.current?.candles.applyOptions({ visible: kind === 'Candles' })
    parts.current?.line.applyOptions({ visible: kind === 'Line' })
  }, [kind])

  useEffect(() => {
    parts.current?.chart.priceScale('right').applyOptions({ mode: logged ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal })
  }, [logged])

  // ── The live price moves the last candle, once a second at most ──
  const { lastPrice } = useWebSocket()
  useEffect(() => {
    const p = parts.current
    const last = candles[candles.length - 1]
    if (!p?.drawn || !last || lastPrice == null) return
    const now = Date.now()
    if (p.live && now - p.live.at < 1000) return
    const time = began(now / 1000, shown)
    if (time < last.time) return
    const from = p.live?.time === time ? p.live : time === last.time ? last : { open: last.close, high: last.close, low: last.close }
    p.live = { time, open: from.open, high: Math.max(from.high, lastPrice), low: Math.min(from.low, lastPrice), at: now }
    p.candles.update({ time: stamp(time), open: p.live.open, high: p.live.high, low: p.live.low, close: lastPrice })
    p.line.update({ time: stamp(time), value: lastPrice })
  }, [lastPrice, candles, shown])

  const toggle = (key: string) => setOn(on.includes(key) ? on.filter((k) => k !== key) : [...on, key])
  const unit = UNIT[shown]

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <Readout candles={candles} shown={shown} range={range} hover={hover} live={lastPrice} />
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <Segmented label="Length of each candle" options={SIZES.map((s) => s.label)} value={SIZES.find((s) => s.value === interval)!.label} onChange={(l) => onIntervalChange(SIZES.find((s) => s.label === l)!.value)} />
          <Segmented label="How the price is drawn" options={KINDS} value={kind} onChange={setKind} />
          <button onClick={() => setLog(!logged)} aria-pressed={logged} className={`min-h-9 rounded-lg px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-white ${logged ? 'bg-ink font-semibold text-page' : 'bg-black/25 text-ink-2 hover:text-ink'}`}>Log scale</button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {/* One row that slides sideways on a phone, so the chart starts sooner */}
        <div className="flex max-w-full items-center gap-x-4 gap-y-2 max-sm:overflow-x-auto max-sm:[scrollbar-width:none] sm:flex-wrap">
        {(['SMA', 'EMA'] as const).map((group) => (
          <div key={group} role="group" aria-label={group === 'SMA' ? 'Simple averages' : 'Exponential averages'} className="flex shrink-0 items-center gap-1 sm:flex-wrap">
            <abbr title={group === 'SMA' ? 'Simple moving average' : 'Exponential moving average, which weighs recent prices more'} className="mr-1 text-xs text-white/65 no-underline">{group}</abbr>
            {AVERAGES.filter((a) => a.kind === group).map((a) => (
              <Chip key={a.key} name={`${a.length}`} full={`${a.length}-${unit} ${group === 'SMA' ? 'simple' : 'exponential'} average`} color={a.color} on={on.includes(a.key)} onClick={() => toggle(a.key)} values={drawn.find((d) => d.key === a.key)?.values} hover={hover} />
            ))}
          </div>
        ))}
        <Chip name="Bollinger" full="Bollinger bands, 20 candles and two deviations" color="#c9d3e8" on={on.includes(BANDS)} onClick={() => toggle(BANDS)} hover={hover} />
        </div>
        {studies && <div><Segmented label="Study under the price" options={STUDIES} value={picked} onChange={setPicked} /></div>}
      </div>

      <div ref={box} className={`mt-3 w-full transition-opacity ${interval === shown ? '' : 'opacity-50'} ${studies ? 'h-[460px] sm:h-[540px]' : 'h-[380px] sm:h-[460px]'}`} />
      <div className="mt-3"><Strip candles={candles} fast={fast} slow={slow} range={range} onMove={show} /></div>
      <p className="mt-3 text-xs text-white/65">
        Source: Yahoo Finance and Binance. Drawn with{' '}
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">TradingView Lightweight Charts™, © 2025 TradingView, Inc.</a>{' '}
        To draw your own lines,{' '}
        <a href="https://www.tradingview.com/chart/?symbol=BINANCE%3ABTCUSDT" target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">open it on TradingView ↗</a>
      </p>
    </div>
  )
}

/** The price and its change over the dates in view, or the candle under the pointer. */
function Readout({ candles, shown, range, hover, live }: { candles: OHLCV[]; shown: TimeInterval; range: Store<Window | null>; hover: Store<number | null>; live: number | null }) {
  const view = useStore(range)
  const at = useStore(hover)
  const last = candles.length - 1
  if (last < 1) return <div className="h-16" />
  const [a, b] = view ? ends(view, candles.length) : [0, last]
  const c = at == null ? null : candles[at]
  const price = c ? c.close : b === last ? (live ?? candles[b].close) : candles[b].close
  const from = c ? candles[Math.max(0, at! - 1)].close : candles[a].close
  const change = (price / from - 1) * 100
  const flat = Math.abs(change) < 0.05
  const when = (time: number) => `${dayMonth(time, true)}${long(shown) ? '' : `, ${clock(time)}`}`
  return (
    <div className="min-h-16 tabular-nums">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-(family-name:--font-display) text-[32px] leading-none font-bold tracking-tight text-white [font-stretch:112%]">{dollars(price)}</span>
        <span className="text-sm font-semibold text-white"><span style={{ color: flat ? undefined : change > 0 ? UP : DOWN }}>{flat ? '◆' : change > 0 ? '▲' : '▼'}</span> {price / from >= 10 ? `${(price / from).toFixed(0)} times` : pct(change)}</span>
        <span className="text-sm text-white/80">{c ? `${shown === '1w' ? 'Week of ' : ''}${when(c.time)}` : `${dayMonth(candles[a].time, true)} to ${b === last ? 'now' : dayMonth(candles[b].time, true)}`}</span>
      </p>
      <p className="mt-2 text-[13px] text-white/75">
        {c
          ? <>Open {dollars(c.open)} · High {dollars(c.high)} · Low {dollars(c.low)}{c.volume > 0 && <> · Volume {shortDollars(c.volume)}</>}</>
          : <>Highest {dollars(candles.slice(a, b + 1).reduce((m, x) => Math.max(m, x.high), 0))} · Lowest {dollars(candles.slice(a, b + 1).reduce((m, x) => Math.min(m, x.low), Infinity))}</>}
      </p>
    </div>
  )
}

/** Turns a line on or off, and reads out its value at the pointer. */
function Chip({ name, full, color, on, onClick, values, hover }: { name: string; full: string; color: string; on: boolean; onClick: () => void; values?: Values; hover: Store<number | null> }) {
  const at = useStore(hover)
  const value = values?.[at ?? values.length - 1]
  return (
    <button onClick={onClick} aria-pressed={on} aria-label={full} title={full} className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-white ${on ? 'bg-white/16 font-medium text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}>
      {on && <span aria-hidden className="h-[3px] w-3.5 rounded-full" style={{ background: color }} />}
      {name}
      {on && value === value && value != null && <span className="min-w-[7.5ch] text-left font-normal text-white/80">{dollars(value)}</span>}
    </button>
  )
}
