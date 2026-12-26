'use client'
import { memo, useMemo, useRef } from 'react'
import type { OHLCV } from '@/lib/types'
import { candleDate } from '@/components/look/series'
import { dayMonth } from './dates'
import { DOWN, UP } from '../theme'
import type { Values } from './lines'
import { useStore, type Store } from './store'
import { ends, fit, type Window } from './window'

const W = 1000
const H = 44

/**
 * Every candle there is, with a window on the ones in view. Drag the window to
 * move through time, or pull either edge to zoom.
 */
export const Strip = memo(function Strip({ candles, fast, slow, range, onMove }: {
  candles: OHLCV[]
  fast: Values
  slow: Values
  range: Store<Window | null>
  onMove: (next: Window) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ part: 'from' | 'to' | 'all'; x: number; start: Window } | null>(null)
  const view = useStore(range)
  const n = candles.length

  const { area, sides, ticks } = useMemo(() => {
    const x = (i: number) => (i / Math.max(1, n - 1)) * W
    const logs = candles.map((c) => Math.log(c.close))
    const [low, high] = [Math.min(...logs), Math.max(...logs)]
    const y = (v: number) => H - 3 - ((v - low) / (high - low || 1)) * (H - 8)
    const step = Math.max(1, Math.floor(n / 700))
    const points: string[] = []
    for (let i = 0; i < n; i += step) points.push(`${x(i).toFixed(1)} ${y(logs[i]).toFixed(1)}`)
    points.push(`${W} ${y(logs[n - 1]).toFixed(1)}`)

    // Teal while the 50 average is above the 200, orange below, grey before either exists
    const sides: { x: number; width: number; color: string }[] = []
    const side = (i: number) => (slow[i] === slow[i] ? (fast[i] >= slow[i] ? UP : DOWN) : '#a9b6d3')
    for (let i = 0, from = 0; i < n; i++) {
      if (i === n - 1 || side(i + 1) !== side(from)) {
        sides.push({ x: x(from), width: x(Math.min(n - 1, i + 1)) - x(from), color: side(from) })
        from = i + 1
      }
    }

    // Years where there are any, otherwise a few days
    const years = candles.flatMap((c, i) => (i && candleDate(c.time).slice(0, 4) !== candleDate(candles[i - 1].time).slice(0, 4) ? [{ at: x(i) / W, text: candleDate(c.time).slice(0, 4) }] : []))
    const ticks = years.length > 2 ? years : [0.1, 0.3, 0.5, 0.7, 0.9].map((at) => ({ at, text: dayMonth(candles[Math.round(at * (n - 1))].time) }))
    return { area: `M${points.join('L')}`, sides, ticks }
  }, [candles, fast, slow, n])

  if (!view || n < 2) return <div className="h-[62px]" />
  const share = (i: number) => Math.min(1, Math.max(0, i / (n - 1)))
  const [a, b] = [share(view.from), share(view.to)]
  const [first, last] = ends(view, n)
  const move = (from: number, to: number) => onMove(fit({ from, to }, n))
  const at = (clientX: number) => {
    const r = box.current!.getBoundingClientRect()
    return ((clientX - r.left) / r.width) * (n - 1)
  }

  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label="Dates shown on the price chart"
      aria-valuemin={0}
      aria-valuemax={n - 1}
      aria-valuenow={last}
      aria-valuetext={`${dayMonth(candles[first].time, true)} to ${dayMonth(candles[last].time, true)}`}
      className="group relative cursor-grab touch-pan-y rounded-md select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white active:cursor-grabbing"
      onPointerDown={(e) => {
        const r = box.current!.getBoundingClientRect()
        const near = e.pointerType === 'touch' ? 22 : 10
        const [left, right] = [Math.abs(e.clientX - r.left - a * r.width), Math.abs(e.clientX - r.left - b * r.width)]
        let start = view
        let part: 'from' | 'to' | 'all' = 'all'
        if (Math.min(left, right) <= near) part = left < right ? 'from' : 'to'
        else if (at(e.clientX) < view.from || at(e.clientX) > view.to) {
          // A press outside brings the window there
          const half = (view.to - view.from) / 2
          start = fit({ from: at(e.clientX) - half, to: at(e.clientX) + half }, n)
          onMove(start)
        }
        drag.current = { part, x: e.clientX, start }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        const by = at(e.clientX) - at(d.x)
        if (d.part === 'all') move(d.start.from + by, d.start.to + by)
        else if (d.part === 'from') move(Math.min(d.start.from + by, d.start.to - 12), d.start.to)
        else {
          const to = Math.max(d.start.to + by, d.start.from + 12)
          onMove({ from: d.start.from, to: fit({ from: d.start.from, to }, n).to })
        }
      }}
      onPointerUp={() => { drag.current = null }}
      onPointerCancel={() => { drag.current = null }}
      onKeyDown={(e) => {
        const width = view.to - view.from
        const by = { ArrowLeft: [-0.1, -0.1], ArrowRight: [0.1, 0.1], ArrowUp: [0.1, 0], ArrowDown: [-0.1, 0], Home: [-n, -n], End: [n, n] }[e.key]
        if (!by) return
        e.preventDefault()
        move(view.from + by[0] * width, view.to + by[1] * width)
      }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden className="block h-11 w-full rounded-md bg-black/20">
        <defs><clipPath id="strip-area"><path d={`${area}L${W} ${H}L0 ${H}Z`} /></clipPath></defs>
        <g clipPath="url(#strip-area)">{sides.map((s) => <rect key={s.x} x={s.x} width={s.width} height={H} fill={s.color} opacity={0.5} />)}</g>
        <path d={area} fill="none" stroke="#fff" strokeOpacity={0.8} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
      </svg>
      <div aria-hidden className="absolute top-0 left-0 h-11 rounded-l-md bg-[#101a33]/55" style={{ width: `${a * 100}%` }} />
      <div aria-hidden className="absolute top-0 right-0 h-11 rounded-r-md bg-[#101a33]/55" style={{ width: `${(1 - b) * 100}%` }} />
      <div aria-hidden className="absolute top-0 h-11 rounded-md border border-white/70 bg-white/8" style={{ left: `${a * 100}%`, width: `max(10px, ${(b - a) * 100}%)` }}>
        <span className="absolute top-1/2 -left-[5px] h-5 w-[9px] -translate-y-1/2 cursor-ew-resize rounded-full bg-white shadow" />
        <span className="absolute top-1/2 -right-[5px] h-5 w-[9px] -translate-y-1/2 cursor-ew-resize rounded-full bg-white shadow" />
      </div>
      <div aria-hidden className="relative h-[18px] text-[11px] text-white/65">
        {ticks.map((t, i) => (
          <span key={t.text} className={`absolute top-1 -translate-x-1/2 ${i % 2 ? 'max-sm:hidden' : ''} ${t.at > 0.97 ? 'hidden' : ''}`} style={{ left: `${t.at * 100}%` }}>{t.text}</span>
        ))}
      </div>
    </div>
  )
})
