'use client'
import { apiPath } from '@/lib/api-path'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useMounted, useStoredState } from '@/hooks/useStoredState'
import type { EquityFundamental } from '@/app/api/equities/fundamentals/route'
import { signed } from '@/lib/format'
import { buttonClass, fieldClass } from '@/components/home/ui'
import { Tile } from '@/components/look/tiles'

const DEFAULTS = ['NVDA', 'AMD', 'TSM', 'AVGO', 'MU', 'ANET', 'SMTC', 'CIEN', 'NVTS', 'AIXA.DE', 'MRVL']
const MAX_SYMBOLS = 30
const SYMBOL = /^[A-Z0-9][A-Z0-9.\-]{0,9}$/

function parseSymbols(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null
  return Array.from(new Set(raw.filter((s): s is string => typeof s === 'string' && SYMBOL.test(s)))).slice(0, MAX_SYMBOLS)
}

async function fetchFundamentals(symbols: string[]): Promise<EquityFundamental[]> {
  const res = await fetch(apiPath(`/api/equities/fundamentals?symbols=${symbols.map(encodeURIComponent).join(',')}`))
  const json = (await res.json()) as { data?: EquityFundamental[]; error?: string }
  if (!res.ok) throw new Error(json.error ?? `Request failed: ${res.status}`)
  return json.data ?? []
}

const NA = <span className="text-ink-3">n/a</span>
const num = (v: number | null, digits: number, prefix = '', suffix = '') =>
  v == null
    ? NA
    : `${v < 0 ? '\u2212' : ''}${prefix}${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}${suffix}`

const signedPct = (v: number | null) => (v == null ? NA : signed(v, 1, '%'))

const pricePrefix = (currency: string | null) => (currency === 'USD' ? '$' : currency ? `${currency} ` : '')

function marketCap(v: number | null) {
  if (v == null) return NA
  return v >= 1e12 ? `$${(v / 1e12).toFixed(2)}tn` : v >= 1e9 ? `$${(v / 1e9).toFixed(1)}bn` : `$${(v / 1e6).toFixed(0)}m`
}

export function EquityWatchlist() {
  const mounted = useMounted()
  const [symbols, setSymbols] = useStoredState('equity-watchlist', parseSymbols, DEFAULTS)
  const [input, setInput] = useState('')
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const { data, isError, isLoading } = useQuery({
    queryKey: ['equity-watchlist', symbols],
    queryFn: () => fetchFundamentals(symbols),
    enabled: mounted && symbols.length > 0,
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    placeholderData: (prev) => prev,
  })
  const bySymbol = new Map((data ?? []).map((d) => [d.symbol, d]))

  const save = (next: string[] | null) => {
    const ok = setSymbols(next)
    setMessage(ok ? null : 'This browser is blocking saved data, so the change was not kept.')
    return ok
  }

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const symbol = input.trim().toUpperCase()
    if (!SYMBOL.test(symbol)) return setMessage('Enter a ticker symbol, such as NVDA.')
    if (symbols.includes(symbol)) return setMessage(`${symbol} is already on the list.`)
    if (symbols.length >= MAX_SYMBOLS) return setMessage(`The list holds up to ${MAX_SYMBOLS}. Remove one first.`)
    setAdding(true)
    try {
      const [found] = await fetchFundamentals([symbol])
      if (found?.price == null) setMessage(`No price found for ${symbol}. Listings outside the US need a suffix, such as 0700.HK or AIXA.DE.`)
      else if (save([...symbols, symbol])) setInput('')
    } catch {
      setMessage(`${symbol} could not be checked just now. Try again shortly.`)
    } finally {
      setAdding(false)
    }
  }

  return (
    <Tile tone="navy">
      <form onSubmit={add} className="mb-4 flex flex-wrap items-center gap-2">
        <input
          aria-label="Ticker to add"
          placeholder="Ticker"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className={`${fieldClass} w-28 uppercase placeholder:normal-case`}
        />
        <button type="submit" disabled={adding} className={buttonClass}>
          {adding ? 'Checking…' : 'Add'}
        </button>
        <button type="button" onClick={() => save(null)} className={buttonClass}>
          Reset to starting list
        </button>
        {message && (
          <span role="status" className="text-sm text-serious">
            {message}
          </span>
        )}
      </form>

      {isError && (
        <p role="alert" className="mb-3 text-sm text-serious">
          ▲ Company data did not load.
        </p>
      )}
      {mounted && symbols.length === 0 && <p className="text-sm text-ink-2">The list is empty. Add a ticker above.</p>}

      {mounted && symbols.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem] border-collapse text-sm">
            <thead>
              <tr className="text-[13px] text-white/80">
                <th scope="col" className="pb-2 pr-3 text-left font-medium">Company</th>
                {['Price', 'Day', 'Market value', 'P/E', 'EPS growth, year', 'Below 52-week high'].map((h) => (
                  <th key={h} scope="col" className="pb-2 pr-4 text-right font-medium">{h}</th>
                ))}
                <th scope="col" className="pb-2"><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody>
              {symbols.map((s) => {
                const d = bySymbol.get(s)
                const offHigh = d?.price != null && d.week52High ? Math.max(0, (1 - d.price / d.week52High) * 100) : null
                const change = d?.changePercent ?? null
                return (
                  <tr key={s} className="border-t border-white/12">
                    <th scope="row" className="py-2 pr-3 text-left font-normal">
                      <span className="font-semibold text-white">{s}</span>
                      <span className="ml-2 text-white/75">{d?.name}</span>
                    </th>
                    {isLoading && !d ? (
                      <td colSpan={6} className="py-2 pr-4 text-right text-ink-3">loading</td>
                    ) : (
                      <>
                        <td className="py-2 pr-4 text-right tabular-nums text-ink">{num(d?.price ?? null, 2, pricePrefix(d?.currency ?? null))}</td>
                        <td className={`py-2 pr-4 text-right tabular-nums ${change == null || change === 0 ? 'text-ink-2' : change > 0 ? 'text-up' : 'text-down'}`}>
                          {signedPct(change)}
                        </td>
                        <td className="py-2 pr-4 text-right tabular-nums text-ink">{marketCap(d?.marketCapUsd ?? null)}</td>
                        <td className="py-2 pr-4 text-right tabular-nums text-ink">{num(d?.peTTM ?? null, 1)}</td>
                        <td className="py-2 pr-4 text-right tabular-nums text-ink">{signedPct(d?.epsGrowthYoY ?? null)}</td>
                        <td className="py-2 pr-4 text-right tabular-nums text-ink">{num(offHigh, 1, '', '%')}</td>
                      </>
                    )}
                    <td className="py-1 text-right">
                      <button onClick={() => save(symbols.filter((x) => x !== s))} aria-label={`Remove ${s}`} title={`Remove ${s}`} className="grid size-8 place-items-center rounded-full text-lg leading-none text-white/60 transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-2 focus-visible:outline-white">
                        ×
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs leading-relaxed text-white/70">Prices from Yahoo Finance; valuation and earnings from Finnhub, mostly US-listed companies only. Market value is in
        US dollars. P/E and earnings cover the past 12 months.</p>
    </Tile>
  )
}
