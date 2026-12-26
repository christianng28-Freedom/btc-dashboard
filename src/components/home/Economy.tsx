'use client'
import { useState } from 'react'
import Link from 'next/link'
import type { EconomyPrint } from '@/app/api/markets/route'
import type { Series } from '@/app/api/markets/history/route'
import { useSize } from '@/hooks/useSize'
import { signed } from '@/lib/format'
import { Figure, monthYear, Note, Panel, SectionTitle, shortDate, tileGrid } from './ui'

/** The US economy as five pictures, each drawn as the thing it measures. */

type Key = EconomyPrint['key']
type Prints = Partial<Record<Key, EconomyPrint>>
type Charts = Partial<Record<Key, Series>>

const time = (date: string) => Date.parse(date)
const quarter = (date: string) => `Q${Math.floor(Number(date.slice(5, 7)) / 3) + 1} ${date.slice(0, 4)}`

/** Positions along a time axis, and back from a pointer to the nearest reading. */
function timeline(series: Series, left: number, right: number) {
  const [a, b] = [time(series[0][0]), time(series[series.length - 1][0])]
  const x = (date: string) => left + ((time(date) - a) / (b - a || 1)) * (right - left)
  const nearest = (px: number) => series.reduce((best, [d], i) => (Math.abs(x(d) - px) < Math.abs(x(series[best][0]) - px) ? i : best), 0)
  return { x, nearest }
}

interface Reading {
  x: number
  title: string
  lines: string[]
}

/** A chart that knows its size in pixels and shows a reading under the pointer. */
function Plot({
  height,
  label,
  className = '',
  wipe,
  read,
  children,
}: {
  height: number
  label: string
  className?: string
  /** Draw the chart from left to right as it scrolls in. */
  wipe?: boolean
  read: (px: number, w: number) => Reading
  children: (w: number, h: number, at: number | null) => React.ReactNode
}) {
  const [ref, { width: w }] = useSize<HTMLDivElement>()
  const [at, setAt] = useState<number | null>(null)
  const move = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    setAt(Math.max(0, Math.min(r.width, e.clientX - r.left)))
  }
  const reading = at != null && w ? read(at, w) : null
  return (
    <div ref={ref} className={`relative touch-pan-y ${className}`} style={{ height }} onPointerDown={move} onPointerMove={move} onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}>
      {w > 0 && (
        <svg width={w} height={height} className={`absolute inset-0 block overflow-visible ${wipe ? 'scrub-wipe' : ''}`} role="img" aria-label={label}>
          {children(w, height, reading && reading.x)}
        </svg>
      )}
      {reading && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 -translate-y-1/3 rounded-lg bg-white px-3 py-1.5 text-sm leading-tight whitespace-nowrap text-[#0c1424] shadow-lg"
          style={{ left: `clamp(4.5rem, ${reading.x}px, calc(100% - 4.5rem))` }}
        >
          <div className="font-semibold">{reading.title}</div>
          {reading.lines.map((l) => (
            <div key={l} className="tabular-nums">{l}</div>
          ))}
        </div>
      )}
    </div>
  )
}

const Print = ({ print, big }: { print: EconomyPrint | undefined; big?: boolean }) => 
  print && <Figure label={print.label} value={print.value} detail={print.detail} href={print.href} big={big} />

const Years = ({ series, x, y }: { series: Series; x: (d: string) => number; y: number }) =>
  [...new Set(series.map(([d]) => d.slice(0, 4)))].slice(1).map((year) => (
    <text key={year} x={Math.max(16, x(`${year}-01-01`))} y={y} textAnchor="middle" className="fill-white/70 text-xs">{year}</text>
  ))

/** Heat: the area between CPI and the Fed's goal glows hotter the higher it goes. */
function Prices({ prints, charts }: { prints: Prints; charts: Charts }) {
  const lines = [
    { key: 'ppi', name: 'PPI', color: '#ff9a7a', width: 2 },
    { key: 'corePce', name: 'Core PCE', color: '#ffd08a', width: 2 },
    { key: 'cpi', name: 'CPI', color: '#ffffff', width: 3.5 },
  ].flatMap((l) => {
    const series = charts[l.key as Key]
    return series && series.length > 1 ? [{ ...l, series }] : []
  })
  const cpi = charts.cpi
  const values = lines.flatMap((l) => l.series.map(([, v]) => v))
  const [lo, hi] = [Math.min(1.6, ...values) - 0.1, Math.max(3, ...values) + 0.2]
  const RIGHT = 104
  const GOAL = 2
  return (
    <Panel from="#4a1d1c" to="#1a1a30" className="sm:col-span-2">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <Print print={prints.cpi} big />
        <div className="flex gap-8">
          <Print print={prints.corePce} />
          <Print print={prints.ppi} />
        </div>
      </div>
      {cpi && cpi.length > 1 && (
        <Plot
          height={170}
          wipe
          className="mt-4"
          label="Three inflation measures over two years against the Fed's 2% goal"
          read={(px, w) => {
            const t = timeline(cpi, 0, w - RIGHT)
            const [date] = cpi[t.nearest(px)]
            return {
              x: t.x(date),
              title: monthYear(date),
              lines: [...lines].reverse().flatMap((l) => {
                const v = l.series.find(([d]) => d === date)?.[1]
                return v == null ? [] : [`${l.name} ${v.toFixed(1)}%`]
              }),
            }
          }}
        >
          {(w, h, at) => {
            const { x } = timeline(cpi, 0, w - RIGHT)
            const y = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (h - 34)
            const trace = (s: Series) => s.map(([d, v], i) => `${i ? 'L' : 'M'}${x(d)} ${y(v)}`).join('')
            // Keep the names at the line ends apart
            const ends = lines.map((l) => ({ ...l, y: y(l.series[l.series.length - 1][1]) })).sort((a, b) => a.y - b.y)
            for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 19)
            return (
              <>
                <defs>
                  <linearGradient id="heat" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y(GOAL)} y2={y(Math.max(...cpi.map(([, v]) => v)))}>
                    <stop offset="0" stopColor="#ff7a2f" stopOpacity="0.08" />
                    <stop offset="0.55" stopColor="#ff7a2f" stopOpacity="0.6" />
                    <stop offset="1" stopColor="#ffc24a" stopOpacity="0.95" />
                  </linearGradient>
                </defs>
                <path d={`${trace(cpi)}V${y(GOAL)}H${x(cpi[0][0])}Z`} fill="url(#heat)" />
                <line x1="0" x2={w - RIGHT} y1={y(GOAL)} y2={y(GOAL)} stroke="#fff" strokeOpacity="0.7" strokeDasharray="2 5" />
                <text x={w - RIGHT + 10} y={y(GOAL) + 4} className="fill-white/80 text-[13px]">Fed goal 2%</text>
                {lines.map((l) => (
                  <path key={l.key} d={trace(l.series)} fill="none" stroke={l.color} strokeWidth={l.width} strokeLinejoin="round" strokeLinecap="round" />
                ))}
                {ends.map((l) => (
                  <g key={l.key}>
                    <circle cx={x(l.series[l.series.length - 1][0])} cy={y(l.series[l.series.length - 1][1])} r={l.width + 1.5} fill={l.color} />
                    <text x={w - RIGHT + 10} y={l.y + 4} className="fill-white text-sm font-semibold">
                      {l.name} <tspan className="font-normal">{l.series[l.series.length - 1][1].toFixed(1)}%</tspan>
                    </text>
                  </g>
                ))}
                {at != null && <line x1={at} x2={at} y1="8" y2={h - 26} stroke="#fff" strokeOpacity="0.6" />}
                <Years series={cpi} x={x} y={h - 4} />
              </>
            )
          }}
        </Plot>
      )}
      <Note className="mt-2 text-white/70!">The glow is how far CPI runs above 2%. The Fed sets that goal on a sister measure, PCE.</Note>
    </Panel>
  )
}

/** A staircase: one step for each change in the Fed's target. */
function FedStairs({ print, series }: { print: EconomyPrint | undefined; series: Series | undefined }) {
  const values = series?.map(([, v]) => v) ?? []
  const [lo, hi] = [Math.min(...values), Math.max(...values)]
  const [DX, DY] = [22, -14] // how far the stairs reach back
  return (
    <Panel from="#35276b" to="#171a38">
      <Print print={print} big />
      {series && series.length > 1 && (
        <Plot
          height={180}
          wipe
          className="mt-auto"
          label="The top of the Fed's target range over two years, as a staircase"
          read={(px, w) => {
            const { x } = timeline(series, 0, w - DX)
            // The last point only repeats the current level up to today
            const i = Math.max(0, series.slice(0, -1).findLastIndex(([d]) => x(d) <= px))
            return {
              x: Math.min(px, w - DX),
              title: `Up to ${series[i][1].toFixed(2)}%`,
              lines: [i || series.length === 2 ? `from ${shortDate(series[i][0])}` : `until ${shortDate(series[1][0])}`],
            }
          }}
        >
          {(w, h, at) => {
            const { x } = timeline(series, 0, w - DX)
            const y = (v: number) => 24 + (1 - (v - lo) / (hi - lo || 1)) * (h - 92)
            const steps = series.slice(0, -1).map(([d, v], i) => ({ d, v, x0: x(d), x1: x(series[i + 1][0]), next: series[i + 1][1] }))
            const shape = (...p: number[][]) => `M${p.map(([a, b]) => `${a} ${b}`).join('L')}Z`
            return (
              <>
                <defs>
                  <linearGradient id="stairs" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y(hi)} y2={h - 22}>
                    <stop offset="0" stopColor="#6d5ad6" />
                    <stop offset="1" stopColor="#211f4a" />
                  </linearGradient>
                </defs>
                {/* Left to right, so a taller block hides what is behind it */}
                {steps.map((s, i) => {
                  const [a, b] = [y(s.v), y(s.next)]
                  return (
                    <g key={s.d}>
                      {s.next < s.v && <path d={shape([s.x1, a], [s.x1, b], [s.x1 + DX, b + DY], [s.x1 + DX, a + DY])} fill="#4b3aa6" />}
                      <path d={shape([s.x0, a], [s.x1, a], [s.x1 + DX, a + DY], [s.x0 + DX, a + DY])} fill={i === steps.length - 1 ? '#ffffff' : '#c3b7ff'} />
                      <path d={shape([s.x0, a], [s.x1, a], [s.x1, h - 22], [s.x0, h - 22])} fill="url(#stairs)" />
                      {s.x1 - s.x0 > 44 && <text x={s.x0 + 6} y={a + 19} className="fill-white text-[13px] font-semibold">{s.v.toFixed(2)}%</text>}
                    </g>
                  )
                })}
                <path d={shape([w - DX, y(steps[steps.length - 1].v)], [w - DX, h - 22], [w, h - 22 + DY], [w, y(steps[steps.length - 1].v) + DY])} fill="#2f2770" />
                {at != null && <line x1={at} x2={at} y1="14" y2={h - 22} stroke="#fff" strokeOpacity="0.6" />}
                <Years series={series} x={x} y={h - 4} />
              </>
            )
          }}
        </Plot>
      )}
    </Panel>
  )
}

/** A city at night: every lit window is 10,000 jobs, and lost jobs hang below the street. */
function JobsSkyline({ prints, series: all }: { prints: Prints; series: Series | undefined }) {
  // Two years of buildings are too thin to read on a phone
  const [ref, { width }] = useSize<HTMLDivElement>()
  const series = width < 420 ? all?.slice(-13) : all
  const PER_WINDOW = 10
  const lit = series?.map(([, v]) => Math.round(Math.abs(v) / PER_WINDOW)) ?? []
  const floors = (up: boolean) => Math.ceil(Math.max(1, ...lit.filter((_, i) => (series![i][1] >= 0) === up)) / 2)
  return (
    <Panel from="#152a52" to="#0e1830" className="sm:col-span-2">
      <div ref={ref} className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <Print print={prints.jobs} big />
        <Print print={prints.unemployment} />
      </div>
      {series && series.length > 1 && (
        <Plot
          height={180}
          className="scrub-trail mt-4"
          label="Jobs added or lost each month, drawn as buildings with one window for every 10,000 jobs"
          read={(px, w) => {
            const i = Math.min(series.length - 1, Math.floor((px / w) * series.length))
            return { x: ((i + 0.5) * w) / series.length, title: `${signed(series[i][1], 0)}k jobs`, lines: [monthYear(series[i][0])] }
          }}
        >
          {(w, h, at) => {
            const step = w / series.length
            const wide = step * 0.76
            const floor = (h - 38) / (floors(true) + floors(false))
            const street = 12 + floors(true) * floor
            const pane = { w: (wide - 6) / 2, h: Math.max(3, floor * 0.6) }
            return (
              <>
                <defs>
                  <linearGradient id="dusk" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor="#5d8dff" stopOpacity="0" />
                    <stop offset="1" stopColor="#5d8dff" stopOpacity="0.28" />
                  </linearGradient>
                </defs>
                <rect x="-40" y={street - 80} width={w + 80} height="80" fill="url(#dusk)" />
                {series.map(([date, v], i) => {
                  const up = v >= 0
                  const rows = Math.ceil(lit[i] / 2)
                  const left = i * step + (step - wide) / 2
                  const on = at != null && Math.abs(at - (i + 0.5) * step) < 1
                  const last = i === series.length - 1
                  return (
                    <g key={date} style={{ '--i': i } as React.CSSProperties} className="scrub-lit">
                      <rect x={left} y={up ? street - rows * floor - 3 : street} width={wide} height={rows * floor + 3} rx="2" fill={on ? '#3a5796' : up ? '#22386a' : '#43232c'} />
                      {Array.from({ length: lit[i] }, (_, k) => {
                        const row = Math.floor(k / 2)
                        return (
                          <rect
                            key={k}
                            x={left + 2 + (k % 2) * (pane.w + 2)}
                            y={up ? street - row * floor - pane.h - 2 : street + row * floor + 3}
                            width={Math.max(1.5, pane.w)}
                            height={pane.h}
                            rx="1"
                            fill={up ? (last || on ? '#fff3c9' : '#ffcf6b') : '#ff8f63'}
                            fillOpacity={last || on ? 1 : 0.82}
                          />
                        )
                      })}
                    </g>
                  )
                })}
                <line x1="-40" x2={w + 40} y1={street} y2={street} stroke="#9db8f5" strokeOpacity="0.7" />
                {series.map(([d], i) =>
                  d.slice(5, 7) === '01' || i === series.length - 1 ? (
                    <text key={d} x={(i + 0.5) * step} y={h - 4} textAnchor={i === series.length - 1 ? 'end' : 'middle'} dx={i === series.length - 1 ? step / 2 : 0} className="fill-white/70 text-xs">
                      {d.slice(5, 7) === '01' ? d.slice(0, 4) : monthYear(d)}
                    </text>
                  ) : null,
                )}
              </>
            )
          }}
        </Plot>
      )}
      <Note className="mt-2 text-white/70!">Each window is 10,000 jobs. Orange windows below the street are jobs lost.</Note>
    </Panel>
  )
}

function Growth({ prints, charts }: { prints: Prints; charts: Charts }) {
  const series = charts.gdp
  const top = Math.max(1, ...(series ?? []).map(([, v]) => v))
  const low = Math.min(0, ...(series ?? []).map(([, v]) => v))
  return (
    <Panel from="#0d4a47" to="#0f2036">
      <Print print={prints.gdp} big />
      {series && series.length > 1 && (
        <Plot
          height={128}
          className="mt-auto"
          label="Annualised GDP growth by quarter"
          read={(px, w) => {
            const i = Math.min(series.length - 1, Math.floor((px / w) * series.length))
            return { x: ((i + 0.5) * w) / series.length, title: `${series[i][1].toFixed(1)}%`, lines: [quarter(series[i][0])] }
          }}
        >
          {(w, h, at) => {
            const step = w / series.length
            const y = (v: number) => 20 + (1 - (v - low) / (top - low)) * (h - 42)
            return (
              <>
                <defs>
                  <linearGradient id="growth" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y(top)} y2={y(0)}>
                    <stop offset="0" stopColor="#5af0c8" />
                    <stop offset="1" stopColor="#1fad9b" stopOpacity="0.25" />
                  </linearGradient>
                </defs>
                {series.map(([d, v], i) => {
                  const last = i === series.length - 1
                  const on = at != null && Math.abs(at - (i + 0.5) * step) < 1
                  return (
                    <g key={d}>
                      <rect x={i * step + 3} width={step - 6} y={Math.min(y(v), y(0))} height={Math.max(2, Math.abs(y(v) - y(0)))} rx="4" fill={v < 0 ? '#e8743f' : 'url(#growth)'} fillOpacity={last || on ? 1 : 0.6} />
                      {last && <text x={(i + 0.5) * step} y={y(v) - 7} textAnchor="middle" className="fill-white text-sm font-semibold">{v.toFixed(1)}</text>}
                      {(i === 0 || last) && <text x={i ? w : 3} y={h - 4} textAnchor={i ? 'end' : 'start'} className="fill-white/70 text-xs">{quarter(d)}</text>}
                    </g>
                  )
                })}
              </>
            )
          }}
        </Plot>
      )}
      {prints.retail && (
        <p className="mt-3 border-t border-white/15 pt-3 text-[13px] text-white/80">
          <Link href={prints.retail.href} className="hover:text-white hover:underline">{prints.retail.label}</Link>{' '}
          <span className="font-semibold text-white">{prints.retail.value}</span> {prints.retail.detail}
        </p>
      )}
    </Panel>
  )
}

/** Water: the surface is the money the Fed has left in the system. */
function Liquidity({ prints, charts }: { prints: Prints; charts: Charts }) {
  const series = charts.netLiquidity
  const values = series?.map(([, v]) => v) ?? []
  const [lo, hi] = [Math.min(...values), Math.max(...values)]
  /** A swell whose length divides the width, so that sliding it by one width loops without a jump. */
  const wave = (w: number, about: number, tall: number) => {
    const long = w / Math.max(1, Math.round(w / about))
    return `M0 0${Array.from({ length: Math.ceil((w * 2) / long) + 1 }, () => `q${long / 4} ${-tall} ${long / 2} 0t${long / 2} 0`).join('')}V400H0Z`
  }
  return (
    <Panel from="#0c2a52" to="#0a1a36" className="pb-0! sm:col-span-2">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <Print print={prints.netLiquidity} big />
        <Print print={prints.m2} />
      </div>
      {series && series.length > 1 && (
        <Plot
          height={200}
          className="-mx-4 mt-auto sm:-mx-5"
          label="Fed net liquidity over two years, drawn as a water level"
          read={(px, w) => {
            const t = timeline(series, 0, w)
            const [d, v] = series[t.nearest(px)]
            return { x: t.x(d), title: `$${v.toFixed(2)}tn`, lines: [shortDate(d)] }
          }}
        >
          {(w, h, at) => {
            const { x } = timeline(series, 0, w)
            const y = (v: number) => 42 + (1 - (v - lo) / (hi - lo || 1)) * (h - 116)
            const line = series.map(([d, v], i) => `${i ? 'L' : 'M'}${x(d)} ${y(v)}`).join('')
            const [iLo, iHi] = [values.indexOf(lo), values.indexOf(hi)]
            const now = series.length - 1
            return (
              <>
                <defs>
                  <clipPath id="water"><path d={`${line}V${h}H0Z`} /></clipPath>
                  <linearGradient id="sea" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor="#4fb4ff" />
                    <stop offset="0.45" stopColor="#1f6fd1" />
                    <stop offset="1" stopColor="#0b2f66" />
                  </linearGradient>
                </defs>
                <g clipPath="url(#water)">
                  <rect width={w} height={h} fill="url(#sea)" />
                  <g transform={`translate(0 ${h * 0.5})`}><path className="swell" d={wave(w, 330, 22)} fill="#5cc0ff" fillOpacity="0.2" /></g>
                  <g transform={`translate(0 ${h * 0.64})`}><path className="swell swell-slow" d={wave(w, 600, 28)} fill="#0b3a80" fillOpacity="0.5" /></g>
                  <g transform={`translate(0 ${h * 0.8})`}><path className="swell" d={wave(w, 400, 20)} fill="#08244f" fillOpacity="0.6" /></g>
                </g>
                <path d={line} fill="none" stroke="#d6efff" strokeWidth="2.5" strokeLinejoin="round" />
                {[iHi, iLo].map((i, k) => (
                  <g key={k}>
                    <circle cx={x(series[i][0])} cy={y(values[i])} r="3.5" fill="#fff" />
                    <text x={Math.max(88, Math.min(w - 88, x(series[i][0])))} y={y(values[i]) + (k ? 24 : -12)} textAnchor="middle" className="fill-white text-[13px] font-medium">
                      {k ? 'Low' : 'High'} ${values[i].toFixed(2)}tn, {monthYear(series[i][0])}
                    </text>
                  </g>
                ))}
                {at != null ? <line x1={at} x2={at} y1="20" y2={h} stroke="#fff" strokeOpacity="0.6" /> : <circle cx={x(series[now][0]) - 6} cy={y(values[now])} r="6" fill="#fff" />}
              </>
            )
          }}
        </Plot>
      )}
    </Panel>
  )
}

export function Economy({ economy, history }: { economy: EconomyPrint[]; history: Charts | null }) {
  const prints: Prints = Object.fromEntries(economy.map((p) => [p.key, p]))
  const charts = history ?? {}
  return (
    <section>
      <SectionTitle aside={<p className="text-sm text-ink-2">Past two years. Hover or tap for earlier readings.</p>}>US economy</SectionTitle>
      {economy.length === 0 ? (
        <p className="text-sm text-ink-2">The data source (FRED) did not respond.</p>
      ) : (
        <div className={tileGrid}>
          <Prices prints={prints} charts={charts} />
          <FedStairs print={prints.fedFunds} series={charts.fedFunds} />
          <Growth prints={prints} charts={charts} />
          <JobsSkyline prints={prints} series={charts.jobs} />
          <Liquidity prints={prints} charts={charts} />
        </div>
      )}
    </section>
  )
}
