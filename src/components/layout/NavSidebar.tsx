'use client'
import { useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLayoutEffect, useRef, useState } from 'react'
import { TAB_GROUPS, TABS, tabFor, type TabLook } from '@/components/look/tabs'
import { extendedHistory } from '@/hooks/useExtendedHistory'
import { useMarkets } from '@/hooks/useMarkets'
import { usePrice } from '@/hooks/usePrice'
import { deriveMoves, formatLevel, formatMoveSize, INSTRUMENT_BY_ID, type InstrumentId } from '@/lib/markets/instruments'

interface Reading {
  text: string
  /** Up, down or neither, for figures that are moves. */
  way: number
  /** What the figure is, for the tooltip and screen readers. */
  means: string
}

/** One live figure per tab, from the prices the top bar has already loaded. */
function useReadings(): Partial<Record<string, Reading>> {
  const { data } = useMarkets()
  const { price, changePercent } = usePrice()
  const day = (id: InstrumentId): Reading | undefined => {
    const snap = data?.instruments.find((s) => s.id === id)
    const inst = INSTRUMENT_BY_ID[id]
    const size = snap && deriveMoves(inst, snap).daySize
    return size == null ? undefined : { text: formatMoveSize(inst, size), way: Math.abs(size) < 0.05 ? 0 : size, means: `${inst.name}, latest day` }
  }
  const print = (key: string, means: string): Reading | undefined => {
    const p = data?.economy.find((e) => e.key === key)
    return p && { text: p.value, way: 0, means }
  }
  const tenYear = data?.instruments.find((s) => s.id === 'us10y')
  return {
    economic: print('cpi', 'US inflation, CPI on a year earlier'),
    rates: tenYear && { text: formatLevel(INSTRUMENT_BY_ID.us10y, tenYear.last), way: 0, means: 'US 10-year yield' },
    commodities: day('gold'),
    equities: day('spx'),
    forex: day('dxy'),
    liquidity: print('netLiquidity', 'Fed net liquidity'),
    overview: price > 0 ? { text: formatMoveSize(INSTRUMENT_BY_ID.btc, changePercent), way: changePercent, means: 'Bitcoin, past 24 hours' } : day('btc'),
  }
}

function Mark() {
  return (
    <svg viewBox="0 0 40 40" className="size-9 flex-shrink-0" aria-hidden>
      <defs>
        <linearGradient id="mark-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--sky-mid)' }} />
          <stop offset="1" style={{ stopColor: 'var(--accent)' }} />
        </linearGradient>
        <clipPath id="mark-edge"><rect width="40" height="40" rx="11" /></clipPath>
      </defs>
      <g clipPath="url(#mark-edge)">
        <rect width="40" height="40" fill="url(#mark-sky)" />
        <circle cx="27" cy="12" r="4.5" fill="#fff" />
        <path d="M0 27l8-7 6 5 9-10 7 8 10-6v23H0z" fill="#0c1424" opacity="0.45" />
        <path d="M0 33l10-6 7 4 10-8 13 9v8H0z" fill="#0c1424" opacity="0.85" />
      </g>
    </svg>
  )
}

/** Every tab about Bitcoin's price works from its full history. */
const needsHistory = (tab: TabLook) => (tab.group === 'Bitcoin' || tab.group === 'Tools') && tab.id !== 'regulation'

function Item({ tab, active, reading }: { tab: TabLook; active: boolean; reading?: Reading }) {
  const client = useQueryClient()
  // Starts the download as the pointer reaches the link, so the tab opens with its charts ready
  const warm = needsHistory(tab) ? () => void client.prefetchQuery(extendedHistory) : undefined
  return (
    <Link
      href={tab.href}
      onPointerEnter={warm}
      onFocus={warm}
      title={reading ? `${tab.label}. ${reading.means}: ${reading.text}` : tab.label}
      aria-current={active ? 'page' : undefined}
      style={{ '--tint': tab.accent } as React.CSSProperties}
      className={`group relative flex min-h-10 items-center justify-center gap-3 rounded-xl px-2 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-white lg:justify-start ${
        active ? 'font-semibold text-white' : 'text-white/75 hover:bg-white/6 hover:text-white'
      }`}
    >
      <span
        className={`nav-chip grid size-8 flex-shrink-0 place-items-center rounded-[10px] text-(--tint) transition-transform duration-300 group-hover:scale-108 motion-reduce:transition-none ${active ? 'nav-chip-on' : ''}`}
      >
        <svg viewBox="0 0 20 20" className="size-[18px]" aria-hidden>{tab.icon}</svg>
      </span>
      <span className="sr-only min-w-0 flex-1 truncate lg:not-sr-only">{tab.label}</span>
      {reading && (
        <span className={`hidden text-[13px] font-medium tabular-nums lg:block ${active ? 'text-white' : reading.way > 0 ? 'text-up' : reading.way < 0 ? 'text-down' : 'text-white/60'}`}>
          {reading.text}
        </span>
      )}
    </Link>
  )
}

export function NavSidebar() {
  const current = tabFor(usePathname()).id
  const readings = useReadings()
  const list = useRef<HTMLDivElement>(null)
  const [spot, setSpot] = useState<{ top: number; height: number } | null>(null)

  // One highlight that glides to the tab being opened
  useLayoutEffect(() => {
    const place = () => {
      const [box, on] = [list.current, list.current?.querySelector<HTMLElement>('[aria-current="page"]')]
      if (!box || !on) return
      const [a, b] = [box.getBoundingClientRect(), on.getBoundingClientRect()]
      setSpot({ top: b.top - a.top, height: b.height })
    }
    place()
    list.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [current])

  return (
    <aside className="flex w-14 flex-shrink-0 flex-col sm:w-[4.5rem] lg:w-[16.5rem]">
      <Link href="/" className="flex h-(--bar) flex-shrink-0 items-center justify-center gap-3 focus-visible:outline-2 focus-visible:outline-white lg:justify-start lg:px-5">
        <Mark />
        <span className="hidden font-(family-name:--font-display) text-[19px] leading-none font-bold tracking-tight text-white [font-stretch:112%] lg:block">Command Centre</span>
        <span className="sr-only lg:hidden">Command Centre</span>
      </Link>
      <nav aria-label="Dashboard" className="min-h-0 flex-1 overflow-y-auto px-1.5 pt-1 pb-4 sm:px-3" style={{ scrollbarWidth: 'none' }}>
        <div ref={list} className="relative">
          {spot && <span aria-hidden className="nav-glide absolute inset-x-0 rounded-xl" style={{ height: spot.height, transform: `translateY(${spot.top}px)` }} />}
          {[undefined, ...TAB_GROUPS].map((group) => (
            <div key={group ?? 'home'} className={group ? 'mt-2.5 border-t border-white/10 pt-2.5 lg:mt-3 lg:border-0 lg:pt-0' : ''}>
              {group && <div className="mb-1 hidden px-2 text-[13px] text-white/60 lg:block">{group}</div>}
              <ul aria-label={group} className="flex flex-col gap-0.5">
                {TABS.filter((t) => t.group === group).map((tab) => (
                  <li key={tab.id}>
                    <Item tab={tab} active={tab.id === current} reading={readings[tab.id]} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>
    </aside>
  )
}
