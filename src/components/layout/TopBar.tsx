'use client'
import Link from 'next/link'
import { useMemo } from 'react'
import type { Series } from '@/app/api/markets/history/route'
import { useMarketHistory } from '@/hooks/useMarketHistory'
import { useMarkets } from '@/hooks/useMarkets'
import { usePrice } from '@/hooks/usePrice'
import { useWebSocket } from '@/hooks/useWebSocket'
import { deriveMoves, formatLevel, formatMoveSize, INSTRUMENT_BY_ID, type InstrumentId } from '@/lib/markets/instruments'

/** In order of importance: the bar shows as many as fit. */
const TICKERS: Array<{ id: InstrumentId; label: string }> = [
  { id: 'btc', label: 'Bitcoin' },
  { id: 'spx', label: 'S&P 500' },
  { id: 'ixic', label: 'Nasdaq' },
  { id: 'gold', label: 'Gold' },
  { id: 'us10y', label: '10-year yield' },
  { id: 'dxy', label: 'US dollar' },
  { id: 'wti', label: 'Oil' },
  { id: 'eth', label: 'Ether' },
  { id: 'sol', label: 'Solana' },
]

/** The past three months in miniature, in the tab's own colour: teal and orange belong to the day's move. */
function Trace({ series }: { series: Series | undefined }) {
  const path = useMemo(() => {
    const points = (series ?? []).slice(-63).map(([, v]) => v)
    if (points.length < 2) return null
    const [lo, hi] = [Math.min(...points), Math.max(...points)]
    return points.map((v, i) => `${i ? 'L' : 'M'}${((i / (points.length - 1)) * 52).toFixed(1)} ${(22 - ((v - lo) / (hi - lo || 1)) * 18).toFixed(1)}`).join('')
  }, [series])
  return (
    <svg viewBox="0 0 54 26" className="h-[26px] w-[54px] flex-shrink-0 text-(--accent)" aria-hidden>
      {path && (
        <>
          <path d={`${path}L52 26L0 26Z`} fill="currentColor" opacity="0.2" />
          <path d={path} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}

export function TopBar() {
  const { price, changePercent } = usePrice()
  const { connectionStatus } = useWebSocket()
  const { data: markets, isError: marketsFailed } = useMarkets()
  const { data: history } = useMarketHistory()
  const live = connectionStatus === 'live'

  const tickers = TICKERS.map(({ id, label }) => {
    const inst = INSTRUMENT_BY_ID[id]
    if (id === 'btc' && price > 0) return { id, label, href: inst.href, level: formatLevel(inst, price), size: changePercent, move: formatMoveSize(inst, changePercent) }
    const snap = markets?.instruments.find((s) => s.id === id)
    if (!snap) return { id, label, href: inst.href, level: markets || marketsFailed ? 'no data' : '…', size: 0, move: null }
    const size = deriveMoves(inst, snap).daySize
    return { id, label, href: inst.href, level: formatLevel(inst, snap.last), size: size ?? 0, move: size == null ? null : formatMoveSize(inst, size) }
  })

  return (
    <header className="flex h-(--bar) flex-shrink-0 items-center gap-3 pr-3 pl-1 sm:gap-5 sm:pr-4">
      {/* Prices, scrollable sideways where they do not all fit */}
      <div className="ticker-fade flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
        {tickers.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            className="flex flex-shrink-0 items-center gap-3 rounded-xl px-2.5 py-1.5 transition-colors hover:bg-white/8 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
          >
            <span className="leading-tight">
              <span className="block text-xs text-white/70">{t.label}</span>
              <span className="flex items-baseline gap-1.5 tabular-nums">
                <span className="text-[15px] font-semibold text-white">{t.level}</span>
                {t.move && <span className={`text-[13px] font-medium ${Math.abs(t.size) < 0.05 ? 'text-white/70' : t.size > 0 ? 'text-up' : 'text-down'}`}>{t.move}</span>}
              </span>
            </span>
            <Trace series={history?.markets[t.id]} />
          </Link>
        ))}
      </div>

      {/* Live Bitcoin price connection */}
      <div
        className="flex flex-shrink-0 items-center gap-2 text-[13px] text-white/80"
        title={live ? 'The Bitcoin price is streaming live' : 'The Bitcoin price refreshes every minute'}
      >
        <span aria-hidden className={`size-2 rounded-full ${live ? 'live-dot bg-up' : 'border border-white/60'}`} />
        <span className="sr-only xl:not-sr-only">{live ? 'Bitcoin live' : 'Bitcoin delayed'}</span>
      </div>
    </header>
  )
}
