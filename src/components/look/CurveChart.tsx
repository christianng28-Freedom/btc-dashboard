'use client'
import { useState } from 'react'
import { useSize } from '@/hooks/useSize'

export interface Curve {
  name: string
  values: Array<number | null>
  color: string
  bold?: boolean
}

/** Lines across a short list of named steps, such as bond maturities. */
export function CurveChart({ steps, curves, format, label, height = 260 }: { steps: string[]; curves: Curve[]; format: (v: number) => string; label: string; height?: number }) {
  const [ref, { width: w }] = useSize<HTMLDivElement>()
  const [at, setAt] = useState<number | null>(null)
  const all = curves.flatMap((c) => c.values.filter((v): v is number => v != null))
  const [min, max] = [Math.min(...all), Math.max(...all)]
  const room = (max - min || 1) * 0.12
  const [lo, hi] = [min - room, max + room]
  const [LEFT, TOP, FOOT] = [46, 8, 26]
  const x = (i: number) => LEFT + 8 + (i / (steps.length - 1)) * (w - LEFT - 24)
  const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (height - TOP - FOOT)
  const gap = [0.1, 0.25, 0.5, 1, 2].find((g) => (hi - lo) / g <= height / 48) ?? 5
  const ticks: number[] = []
  for (let t = Math.ceil(lo / gap) * gap; t <= hi; t += gap) ticks.push(t)

  return (
    <div>
      <ul className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-white/85">
        {curves.map((c) => (
          <li key={c.name} className="flex items-center gap-1.5">
            <span aria-hidden className={`w-4 rounded-full ${c.bold ? 'h-1' : 'h-0.5'}`} style={{ background: c.color }} />
            {c.name}
          </li>
        ))}
      </ul>
      <div
        ref={ref}
        className="relative touch-pan-y"
        style={{ height }}
        onPointerMove={(e) => {
          const px = e.clientX - e.currentTarget.getBoundingClientRect().left
          setAt(Math.max(0, Math.min(steps.length - 1, Math.round(((px - LEFT - 8) / (w - LEFT - 24)) * (steps.length - 1)))))
        }}
        onPointerLeave={() => setAt(null)}
      >
        {w > 0 && all.length > 0 && (
          <svg width={w} height={height} className="scrub-wipe absolute inset-0 overflow-visible" role="img" aria-label={label}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={LEFT} x2={w - 8} y1={y(t)} y2={y(t)} stroke="#fff" strokeOpacity="0.1" />
                <text x={LEFT - 8} y={y(t) + 4} textAnchor="end" className="fill-white/65 text-xs tabular-nums">{format(t)}</text>
              </g>
            ))}
            {steps.map((s, i) => (w > 460 || i % 2 === 0) && <text key={s} x={x(i)} y={height - 6} textAnchor="middle" className="fill-white/75 text-xs">{s}</text>)}
            {at != null && <line x1={x(at)} x2={x(at)} y1={TOP} y2={height - FOOT} stroke="#fff" strokeOpacity="0.5" />}
            {[...curves].reverse().map((c) => {
              const points = c.values.flatMap((v, i) => (v == null ? [] : [[x(i), y(v)] as const]))
              return (
                <g key={c.name}>
                  {c.bold && <path d={`M${points.map((p) => p.join(' ')).join('L')}L${points[points.length - 1][0]} ${height - FOOT}L${points[0][0]} ${height - FOOT}Z`} fill={c.color} opacity="0.16" />}
                  <path d={`M${points.map((p) => p.join(' ')).join('L')}`} fill="none" stroke={c.color} strokeWidth={c.bold ? 3.5 : 2} strokeLinejoin="round" strokeLinecap="round" />
                  {c.values.map((v, i) => {
                    if (v == null) return null
                    const before = c.values.slice(0, i).findLast((p) => p != null)
                    const falls = c.bold && before != null && v < before
                    return <circle key={i} cx={x(i)} cy={y(v)} r={falls ? 6 : c.bold ? 4.5 : 3} fill={falls ? '#ff8a5c' : c.color} stroke={falls ? '#fff' : 'none'} strokeWidth="1.5" />
                  })}
                </g>
              )
            })}
          </svg>
        )}
        {at != null && (
          <div
            className="pointer-events-none absolute top-0 z-10 rounded-lg bg-white px-3 py-1.5 text-sm leading-tight whitespace-nowrap text-[#0c1424] shadow-lg"
            style={x(at) < w / 2 ? { left: x(at) + 12 } : { right: w - x(at) + 12 }}
          >
            <div className="font-semibold">{steps[at]}</div>
            {curves.map((c) => c.values[at] != null && <div key={c.name}>{c.name} {format(c.values[at]!)}</div>)}
          </div>
        )}
      </div>
    </div>
  )
}
