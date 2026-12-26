import { NextRequest, NextResponse } from 'next/server'
import { fetchCompanyFigures } from '@/lib/api/finnhub'
import { loadYahooQuote, type Quote } from '@/lib/server/market-series'

// Prices and valuation for the Equities page watchlist. Public market data only.

export interface EquityFundamental {
  symbol: string
  name: string | null
  price: number | null
  /** Of the price and the 52-week high. */
  currency: string | null
  changePercent: number | null
  week52High: number | null
  marketCapUsd: number | null
  peTTM: number | null
  epsGrowthYoY: number | null // percent
}

const SYMBOL = /^[A-Z0-9][A-Z0-9.\-]{0,9}$/

async function toUsd(amount: number | null, currency: string | null): Promise<number | null> {
  if (amount == null || currency == null) return null
  if (currency === 'USD') return amount
  const perDollar = await loadYahooQuote(`${currency}=X`).catch(() => null)
  return perDollar && perDollar.price > 0 ? amount / perDollar.price : null
}

async function loadCompany(symbol: string): Promise<EquityFundamental> {
  // Either source can be missing without losing the other
  const warn = (err: unknown) => {
    console.warn(`[/api/equities/fundamentals] ${symbol}:`, err instanceof Error ? err.message : err)
    return null
  }
  const [quote, figures] = await Promise.all([
    loadYahooQuote(symbol).catch(warn) as Promise<Quote | null>,
    fetchCompanyFigures(symbol).catch(warn),
  ])
  return {
    symbol,
    name: quote?.name ?? figures?.name ?? null,
    price: quote?.price ?? null,
    currency: quote?.currency ?? null,
    changePercent: quote?.changePercent ?? null,
    week52High: quote?.week52High ?? null,
    marketCapUsd: await toUsd(figures?.marketCap ?? null, figures?.currency ?? null),
    peTTM: figures?.peTTM ?? null,
    epsGrowthYoY: figures?.epsGrowthYoY ?? null,
  }
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get('symbols') ?? ''
  const symbols = Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => SYMBOL.test(s)),
    ),
  ).slice(0, 30)

  if (symbols.length === 0) {
    return NextResponse.json({ error: 'symbols query param is required' }, { status: 400 })
  }

  const data = await Promise.all(symbols.map(loadCompany))
  return NextResponse.json(
    { data },
    { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } },
  )
}
