'use client'
import { useId, useMemo, useState } from 'react'
import type { Series } from '@/app/api/markets/history/route'
import { useSize } from '@/hooks/useSize'
import { shiftDays } from '@/lib/calc/series-stats'
import { formatLevel, formatMoveSize, moveSize } from '@/lib/markets/instruments'
import { mix, tileFill } from './color'
import type { MarketRow } from './MovesTable'
import { Figure, Panel, Segmented, shortDate } from './ui'

const RANGES = ['1M', '3M', '1Y', '2Y'] as const
type Range = (typeof RANGES)[number]
const DAYS: Record<Range, number> = { '1M': 31, '3M': 92, '1Y': 365, '2Y': 731 }
const PAD = { top: 22, bottom: 30, left: 2, right: 6 }

function Plot({ row, series, range }: { row: MarketRow; series: Series; range: Range }) {
  const { inst, snap, moves } = row
  const [ref, { width, height }] = useSize<HTMLDivElement>()
  const [at, setAt] = useState<number | null>(null)
  const gradient = useId()

  const chart = useMemo(() => {
    if (!width || !height) return null
    const from = shiftDays(snap.asOf, -DAYS[range])
    const pts = series.filter(([d]) => d >= from)
    if (pts.length < 2) return null
    // The latest price can be newer than the last stored close
    if (pts[pts.length - 1][0] === snap.asOf) pts[pts.length - 1] = [snap.asOf, snap.last]
    const t = pts.map(([d]) => Date.parse(d))
    const v = pts.map(([, x]) => x)
    const [lo, hi] = [Math.min(...v), Math.max(...v)]
    const span = hi - lo || 1
    const x = (i: number) => PAD.left + ((t[i] - t[0]) / (t[t.length - 1] - t[0])) * (width - PAD.left - PAD.right)
    const y = (val: number) => PAD.top + (1 - (val - lo) / span) * (height - PAD.top - PAD.bottom - 10)
    const path = (a: number, b: number) =>
      pts.slice(a, b + 1).map((p, i) => `${i ? 'L' : 'M'}${x(a + i).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('')
    const weekFrom = snap.weekAgo ? pts.findIndex(([d]) => d >= snap.weekAgo!.date) : -1
    return { pts, v, x, y, path, weekFrom, lowAt: v.indexOf(lo), highAt: v.indexOf(hi) }
  }, [series, snap, range, width, height])

  const n = chart?.pts.length ?? 0
  const week = (moves.weekSize ?? 0) >= 0 ? '#5af0c8' : '#ff9a6a'
  const show = at != null && at < n ? at : null

  const move = (e: React.PointerEvent) => {
    if (!chart) return
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    let best = 0
    for (let i = 1; i < n; i++) if (Math.abs(chart.x(i) - px) < Math.abs(chart.x(best) - px)) best = i
    setAt(best)
  }
  const anchor = (px: number) => (px < 70 ? 'start' : px > width - 70 ? 'end' : 'middle')

  return (
    <div ref={ref} className="absolute inset-0 touch-pan-y" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
      {chart && (
        <svg width={width} height={height} role="img" aria-label={`${inst.name} over ${range}, from ${formatLevel(inst, chart.v[0])} to ${formatLevel(inst, chart.v[n - 1])}`}>
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${chart.path(0, n - 1)}L${chart.x(n - 1)} ${height - PAD.bottom}L${chart.x(0)} ${height - PAD.bottom}Z`} fill={`url(#${gradient})`} />
          <path d={chart.path(0, n - 1)} fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.75" strokeLinejoin="round" />
          {chart.weekFrom >= 0 && (
            <path d={chart.path(chart.weekFrom, n - 1)} fill="none" stroke={week} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
          )}
          <circle cx={chart.x(n - 1)} cy={chart.y(chart.v[n - 1])} r="5" fill={week} />
          {show == null &&
            [
              { i: chart.highAt, label: 'High', dy: -9 },
              { i: chart.lowAt, label: 'Low', dy: 17 },
            ].map(({ i, label, dy }) => (
              <text key={label} x={chart.x(i)} y={chart.y(chart.v[i]) + dy} textAnchor={anchor(chart.x(i))} className="fill-white/85 text-xs">
                {label} {formatLevel(inst, chart.v[i])}
              </text>
            ))}
          <text x={PAD.left} y={height - 6} className="fill-white/70 text-xs">{shortDate(chart.pts[0][0])}</text>
          <text x={width - PAD.right} y={height - 6} textAnchor="end" className="fill-white/70 text-xs">{shortDate(chart.pts[n - 1][0])}</text>
          {show != null && (
            <g>
              <line x1={chart.x(show)} x2={chart.x(show)} y1={PAD.top - 6} y2={height - PAD.bottom} stroke="#fff" strokeOpacity="0.5" />
              <circle cx={chart.x(show)} cy={chart.y(chart.v[show])} r="5" fill="#fff" />
              <text x={chart.x(show)} y={13} textAnchor={anchor(chart.x(show))} className="fill-ink text-[13px] font-semibold">
                {formatLevel(inst, chart.v[show])}, {shortDate(chart.pts[show][0])}
              </text>
            </g>
          )}
        </svg>
      )}
    </div>
  )
}

export function FocusChart({ row, series, failed, className = '' }: { row: MarketRow; series: Series | undefined; failed: boolean; className?: string }) {
  const [range, setRange] = useState<Range>('1Y')
  const { inst, snap, moves } = row
  const yearAgo = series?.findLast(([d]) => d <= shiftDays(snap.asOf, -365))
  const stats: Array<[string, string]> = [
    ['Day', moves.daySize == null ? 'n/a' : formatMoveSize(inst, moves.daySize)],
    ['Week', moves.weekSize == null ? 'n/a' : formatMoveSize(inst, moves.weekSize)],
    ['Year', yearAgo ? formatMoveSize(inst, moveSize(inst, yearAgo[1], snap.last)) : 'n/a'],
  ]
  return (
    // The tile takes the colour of the market picked on the map
    <Panel from={mix('#131e33', tileFill(moves.weekSize, moves.timesUsual), 0.6)} to="#101a30" className={className}>
      <Figure heading big label={inst.name} href={inst.href} value={formatLevel(inst, snap.last)} detail={`${shortDate(snap.asOf)}${moves.timesUsual == null ? '' : `, moved ${moves.timesUsual.toFixed(1)}× its usual week`}`} />
      <div className="relative mt-3 min-h-36 flex-1">
        {series ? (
          // Keyed, so each new market or range draws itself in
          <div key={`${inst.id}-${range}`} className="wipe-in absolute inset-0">
            <Plot row={row} series={series} range={range} />
          </div>
        ) : (
          <p className="flex h-36 items-center text-sm text-white/80">{failed ? 'The price history did not load.' : 'Loading chart'}</p>
        )}
      </div>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-[13px]">
        {stats.map(([k, v]) => (
          <div key={k} className="whitespace-nowrap">
            <dt className="text-xs text-white/80">{k}</dt>
            <dd className="font-semibold tabular-nums text-white">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3">
        <Segmented label="Chart range" options={RANGES} value={range} onChange={setRange} />
      </div>
    </Panel>
  )
}
