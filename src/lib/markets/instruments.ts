/**
 * One entry per market the dashboard quotes, with exactly one source each.
 * The top bar, home page and Equities tab all read from this list, so the same
 * index cannot show two different prices.
 */

export type InstrumentGroup = 'Stocks' | 'Rates and credit' | 'Currencies' | 'Commodities' | 'Crypto'

export type InstrumentUnit =
  | 'price' // quoted as a level, moves in percent
  | 'yield' // quoted in percent, moves in basis points
  | 'spread' // quoted and moves in basis points

export interface Instrument {
  id: string
  name: string
  group: InstrumentGroup
  unit: InstrumentUnit
  decimals: number
  prefix?: string
  source: { provider: 'yahoo'; ticker: string } | { provider: 'fred'; series: string; scale?: number }
  href: string
}

export const INSTRUMENTS = [
  { id: 'spx',     name: 'S&P 500',              group: 'Stocks', unit: 'price', decimals: 0, source: { provider: 'yahoo', ticker: '^GSPC' }, href: '/global/equities' },
  { id: 'ixic',    name: 'Nasdaq Composite',     group: 'Stocks', unit: 'price', decimals: 0, source: { provider: 'yahoo', ticker: '^IXIC' }, href: '/global/equities' },
  { id: 'rut',     name: 'Russell 2000',         group: 'Stocks', unit: 'price', decimals: 0, source: { provider: 'yahoo', ticker: '^RUT' }, href: '/global/equities' },
  { id: 'dax',     name: 'DAX',                  group: 'Stocks', unit: 'price', decimals: 0, source: { provider: 'yahoo', ticker: '^GDAXI' }, href: '/global/equities' },
  { id: 'n225',    name: 'Nikkei 225',           group: 'Stocks', unit: 'price', decimals: 0, source: { provider: 'yahoo', ticker: '^N225' }, href: '/global/equities' },
  { id: 'hsi',     name: 'Hang Seng',            group: 'Stocks', unit: 'price', decimals: 0, source: { provider: 'yahoo', ticker: '^HSI' }, href: '/global/equities' },
  { id: 'vix',     name: 'VIX',                  group: 'Stocks', unit: 'price', decimals: 1, source: { provider: 'yahoo', ticker: '^VIX' }, href: '/global/equities' },
  { id: 'us2y',    name: 'US 2-year yield',      group: 'Rates and credit', unit: 'yield', decimals: 2, source: { provider: 'fred', series: 'DGS2' }, href: '/global/rates' },
  { id: 'us10y',   name: 'US 10-year yield',     group: 'Rates and credit', unit: 'yield', decimals: 2, source: { provider: 'fred', series: 'DGS10' }, href: '/global/rates' },
  { id: 'real10y', name: 'US 10-year real yield', group: 'Rates and credit', unit: 'yield', decimals: 2, source: { provider: 'fred', series: 'DFII10' }, href: '/global/rates' },
  { id: 'curve',   name: 'Yield curve (10y less 2y)', group: 'Rates and credit', unit: 'spread', decimals: 0, source: { provider: 'fred', series: 'T10Y2Y', scale: 100 }, href: '/global/rates' },
  { id: 'hy',      name: 'High-yield spread',    group: 'Rates and credit', unit: 'spread', decimals: 0, source: { provider: 'fred', series: 'BAMLH0A0HYM2', scale: 100 }, href: '/global/rates' },
  { id: 'dxy',     name: 'US dollar index (DXY)', group: 'Currencies', unit: 'price', decimals: 2, source: { provider: 'yahoo', ticker: 'DX-Y.NYB' }, href: '/global/forex' },
  { id: 'usdjpy',  name: 'Dollar / yen',         group: 'Currencies', unit: 'price', decimals: 2, source: { provider: 'yahoo', ticker: 'JPY=X' }, href: '/global/forex' },
  { id: 'gold',    name: 'Gold',                 group: 'Commodities', unit: 'price', decimals: 0, prefix: '$', source: { provider: 'yahoo', ticker: 'GC=F' }, href: '/global/commodities' },
  { id: 'wti',     name: 'WTI crude oil',        group: 'Commodities', unit: 'price', decimals: 2, prefix: '$', source: { provider: 'yahoo', ticker: 'CL=F' }, href: '/global/commodities' },
  { id: 'copper',  name: 'Copper',               group: 'Commodities', unit: 'price', decimals: 2, prefix: '$', source: { provider: 'yahoo', ticker: 'HG=F' }, href: '/global/commodities' },
  { id: 'btc',     name: 'Bitcoin',              group: 'Crypto', unit: 'price', decimals: 0, prefix: '$', source: { provider: 'yahoo', ticker: 'BTC-USD' }, href: '/bitcoin' },
  { id: 'eth',     name: 'Ether',                group: 'Crypto', unit: 'price', decimals: 0, prefix: '$', source: { provider: 'yahoo', ticker: 'ETH-USD' }, href: '/bitcoin/market-cap' },
  { id: 'sol',     name: 'Solana',               group: 'Crypto', unit: 'price', decimals: 2, prefix: '$', source: { provider: 'yahoo', ticker: 'SOL-USD' }, href: '/bitcoin/market-cap' },
] as const satisfies readonly Instrument[]

export type InstrumentId = (typeof INSTRUMENTS)[number]['id']

export const INSTRUMENT_BY_ID = Object.fromEntries(INSTRUMENTS.map((i) => [i.id, i])) as unknown as Record<
  InstrumentId,
  Instrument
>

/** What the API returns for each instrument. All moves are matched by date. */
export interface MarketSnapshot {
  id: InstrumentId
  last: number
  asOf: string
  /** Previous observation. */
  prev: { value: number; date: string } | null
  /** The value a week before `asOf`. */
  weekAgo: { value: number; date: string } | null
  /** Average size of a one-week move over the past year, ignoring direction. */
  usualWeek: number | null
  range1y: { low: number; high: number; lowDate: string; highDate: string } | null
}

export function moveMode(unit: InstrumentUnit): 'pct' | 'diff' {
  return unit === 'price' ? 'pct' : 'diff'
}

/** Signed size of a move, in percent for prices and basis points otherwise. */
export function moveSize(inst: Instrument, from: number, to: number): number {
  if (inst.unit === 'price') return ((to - from) / Math.abs(from)) * 100
  // Yields arrive in percent, spreads already in basis points
  return inst.unit === 'yield' ? (to - from) * 100 : to - from
}

const MINUS = '\u2212'

export function formatLevel(inst: Instrument, v: number): string {
  if (inst.unit === 'yield') return `${v.toFixed(inst.decimals)}%`
  if (inst.unit === 'spread') return `${v < 0 ? MINUS : ''}${Math.abs(Math.round(v))} bps`
  return `${inst.prefix ?? ''}${v.toLocaleString('en-US', {
    minimumFractionDigits: inst.decimals,
    maximumFractionDigits: inst.decimals,
  })}`
}

export function formatMoveSize(inst: Instrument, size: number): string {
  const abs = Math.abs(size)
  const body = inst.unit === 'price' ? `${abs.toFixed(1)}%` : `${Math.round(abs)} bps`
  const isZero = inst.unit === 'price' ? abs < 0.05 : Math.round(abs) === 0
  return isZero ? body : `${size > 0 ? '+' : MINUS}${body}`
}

export interface DerivedMoves {
  daySize: number | null
  weekSize: number | null
  /** This week's move as a multiple of the usual week. */
  timesUsual: number | null
  /** 0 at the one-year low, 100 at the high. */
  position: number | null
}

export function deriveMoves(inst: Instrument, s: MarketSnapshot): DerivedMoves {
  const weekSize = s.weekAgo ? moveSize(inst, s.weekAgo.value, s.last) : null
  const usual = s.usualWeek != null ? (inst.unit === 'yield' ? s.usualWeek * 100 : s.usualWeek) : null
  const r = s.range1y
  return {
    daySize: s.prev ? moveSize(inst, s.prev.value, s.last) : null,
    weekSize,
    timesUsual: weekSize != null && usual ? Math.abs(weekSize) / usual : null,
    position: r ? (r.high === r.low ? 50 : ((s.last - r.low) / (r.high - r.low)) * 100) : null,
  }
}
