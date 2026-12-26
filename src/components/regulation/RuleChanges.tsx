'use client'
import { useMemo, useState } from 'react'
import { buttonClass, Figure, shortDate } from '@/components/home/ui'
import { Chip } from '@/components/look/fields'
import { Tile } from '@/components/look/tiles'
import { useSize } from '@/hooks/useSize'

export interface RuleChange {
  id: string
  date: string
  country: string
  region: string
  title: string
  description: string
  sentiment: 'bullish' | 'bearish' | 'neutral'
  category: string
  source: string
}

const SIDES = {
  bullish: { label: 'Good for Bitcoin', mark: '▲', color: '#3fcbb7', from: '#125450', to: '#122236' },
  neutral: { label: 'Neutral', mark: '◆', color: '#c9d3e8', from: '#2f3c5e', to: '#151d34' },
  bearish: { label: 'Bad for Bitcoin', mark: '▼', color: '#ff8a5c', from: '#653021', to: '#1d1a2c' },
} as const
type Side = keyof typeof SIDES
const REGIONS = ['Americas', 'Europe', 'Asia-Pacific', 'Middle East & Africa']
const FIRST = 12
const quarter = (date: string) => Number(date.slice(0, 4)) * 4 + Math.floor((Number(date.slice(5, 7)) - 1) / 3)

/** One dot per change, stacked by quarter: good ones up, bad ones down, neutral on the line. */
function Tally({ events, picked, onPick }: { events: RuleChange[]; picked: string | null; onPick: (id: string) => void }) {
  const [ref, { width }] = useSize<HTMLDivElement>()
  const [over, setOver] = useState<string | null>(null)
  const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date))
  const [first, last] = [2017 * 4, Math.max(quarter(new Date().toISOString()), ...sorted.map((e) => quarter(e.date)))]
  const step = (width - 24) / (last - first + 1)
  const r = Math.max(3.5, Math.min(8, step * 0.42))
  const counts = new Map<string, number>()
  const dots = sorted.map((e) => {
    const key = `${quarter(e.date)}${e.sentiment}`
    const n = counts.get(key) ?? 0
    counts.set(key, n + 1)
    return { e, x: 12 + (quarter(e.date) - first + 0.5) * step, n }
  })
  const most = (side: Side) => Math.max(1, ...dots.filter((d) => d.e.sentiment === side).map((d) => d.n + 1))
  const gap = r * 2 + 2
  const line = most('bullish') * gap + r + 14
  const height = line + r + 8 + most('bearish') * gap + 26
  const y = (side: Side, n: number) => (side === 'bullish' ? line - r - 6 - (n + 0.5) * gap : side === 'bearish' ? line + r + 6 + (n + 0.5) * gap : line)
  const shown = dots.find((d) => d.e.id === (over ?? ''))
  return (
    <div ref={ref} className="relative" style={{ minHeight: height }}>
      {width > 0 && (
        <svg width={width} height={height} role="group" aria-label="Rule changes by quarter" onPointerLeave={() => setOver(null)}>
          <line x1="0" x2={width} y1={line} y2={line} stroke="#fff" strokeOpacity="0.28" />
          {Array.from({ length: Math.ceil((last - first) / 4) }, (_, i) => 2017 + i).filter((v) => step * 4 > 42 || v % 2).map((v) => (
            <text key={v} x={12 + (v * 4 - first) * step} y={height - 6} className="fill-white/75 text-xs">{v}</text>
          ))}
          {dots.map(({ e, x, n }) => (
            <circle
              key={e.id} cx={x + (e.sentiment === 'neutral' ? n * 5 : 0)} cy={y(e.sentiment, n)} r={over === e.id || picked === e.id ? r + 2 : r}
              fill={SIDES[e.sentiment].color} stroke={picked === e.id || over === e.id ? '#fff' : '#121b33'} strokeWidth="2" className="cursor-pointer transition-[r]"
              onPointerEnter={() => setOver(e.id)} onClick={() => onPick(e.id)}
            />
          ))}
        </svg>
      )}
      {shown && (
        <div className="pointer-events-none absolute z-10 max-w-72 rounded-lg bg-white px-3 py-2 text-sm text-[#0c1424] shadow-lg" style={{ top: Math.max(0, y(shown.e.sentiment, shown.n) - 24), ...(shown.x > width / 2 ? { right: width - shown.x + 16 } : { left: shown.x + 16 }) }}>
          <div className="text-xs">{shortDate(shown.e.date)}, {shown.e.country}</div>
          <div className="font-semibold">{shown.e.title}</div>
        </div>
      )}
    </div>
  )
}

export function RuleChanges({ events }: { events: RuleChange[] }) {
  const [region, setRegion] = useState<string | null>(null)
  const [side, setSide] = useState<Side | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)

  const here = useMemo(() => events.filter((e) => !region || e.region === region).sort((a, b) => b.date.localeCompare(a.date)), [events, region])
  const shown = here.filter((e) => !side || e.sentiment === side)
  const cards = all ? shown : shown.slice(0, FIRST)
  const pick = (id: string) => {
    setOpen(id)
    if (shown.findIndex((e) => e.id === id) >= FIRST) setAll(true)
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })))
  }

  return (
    <>
      <Tile tone="steel" className="sm:col-span-2 xl:col-span-4">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div className="flex flex-wrap gap-x-10 gap-y-3">
            {(Object.keys(SIDES) as Side[]).map((s) => (
              <Figure key={s} label={`${SIDES[s].mark} ${SIDES[s].label}`} value={String(here.filter((e) => e.sentiment === s).length)} />
            ))}
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Region">
              <Chip on={!region} onClick={() => setRegion(null)}>Everywhere</Chip>
              {REGIONS.map((x) => <Chip key={x} on={region === x} onClick={() => setRegion(x)}>{x.replace('&', 'and')}</Chip>)}
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Effect">
              <Chip on={!side} onClick={() => setSide(null)}>All changes</Chip>
              {(Object.keys(SIDES) as Side[]).map((s) => <Chip key={s} on={side === s} color={SIDES[s].color} onClick={() => setSide(s)}>{SIDES[s].label}</Chip>)}
            </div>
          </div>
        </div>
        <div className="mt-4"><Tally events={shown} picked={open} onPick={pick} /></div>
        <p className="mt-1 text-xs text-white/75">Each dot is one change, by quarter. Good ones stack up and bad ones down. Click one to read it.</p>
      </Tile>

      {cards.map((e) => {
        const look = SIDES[e.sentiment]
        const isOpen = open === e.id
        return (
          <article key={e.id} id={e.id} className="scrub-card flex flex-col rounded-2xl p-4 sm:p-5" style={{ background: `linear-gradient(160deg, ${look.from}, ${look.to})` }}>
            <p className="flex items-center justify-between gap-3 text-[13px] text-white/80">
              <span>{e.country}, {e.category.toLowerCase().replace('etf', 'ETF')}</span>
              <time dateTime={e.date} className="whitespace-nowrap">{shortDate(e.date)}</time>
            </p>
            <h3 className="mt-2 text-[17px] leading-snug font-semibold text-balance text-white">{e.title}</h3>
            {isOpen && (
              <>
                <p className="mt-3 text-sm leading-relaxed text-white/85">{e.description}</p>
                <p className="mt-2 text-xs text-white/70">Source: {e.source}</p>
              </>
            )}
            <div className="mt-auto flex items-center justify-between gap-3 pt-4 text-[13px]">
              <span className="text-white/80"><span aria-hidden>{look.mark}</span> {look.label}</span>
              <button onClick={() => setOpen(isOpen ? null : e.id)} aria-expanded={isOpen} className="min-h-7 rounded-md px-2 font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-white">
                {isOpen ? 'Close' : 'Read'}
              </button>
            </div>
          </article>
        )
      })}
      {!shown.length && <p className="col-span-full py-8 text-center text-sm text-ink-2">No change matches both choices.</p>}
      {shown.length > FIRST && (
        <div className="col-span-full flex justify-center pt-1">
          <button onClick={() => setAll((x) => !x)} className={buttonClass}>{all ? 'Show only the latest' : `Show all ${shown.length} changes`}</button>
        </div>
      )}
    </>
  )
}
