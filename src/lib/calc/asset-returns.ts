import type { MarketHistory, Series } from '@/app/api/markets/history/route'
import { daysBetween, shiftMonths } from '@/lib/calc/series-stats'
import type { QuadrantInfo } from '@/lib/markets/quadrants'

/** What the five assets in the growth and inflation rulebook have really returned. */

const MONTHS = 3

function ends(series: Series | undefined): [from: number, to: number] | null {
  const last = series?.[series.length - 1]
  if (!series || !last) return null
  const target = shiftMonths(last[0], -MONTHS)
  const from = series.findLast(([d]) => d <= target)
  // A hole in the data is not a three-month change
  return from && daysBetween(from[0], target) <= 10 ? [from[1], last[1]] : null
}

/** Price sensitivity of a ten-year bond that pays its own yield. */
const duration = (yieldPct: number) => (1 - (1 + yieldPct / 200) ** -20) / (yieldPct / 100)

export type AssetReturns = Partial<Record<string, number>>

/** Percent over three months. Treasuries and cash are estimated from yields and the Fed's rate. */
export function assetReturns({ markets, economy }: Pick<MarketHistory, 'markets' | 'economy'>): AssetReturns {
  const out: AssetReturns = {}
  for (const [name, id] of [['Equities', 'spx'], ['Gold', 'gold'], ['Bitcoin', 'btc']] as const) {
    const e = ends(markets[id])
    if (e) out[name] = (e[1] / e[0] - 1) * 100
  }
  const y = ends(markets.us10y)
  if (y) out.Treasuries = (y[0] * MONTHS) / 12 - duration(y[0]) * (y[1] - y[0])
  const rate = economy.fedFunds?.at(-1)?.[1]
  if (rate != null) out.Cash = (rate * MONTHS) / 12
  return out
}

const inSentence = (name: string) => (name === 'Bitcoin' || name === 'Treasuries' ? name : name.toLowerCase())

/** One sentence on whether the market has followed the rulebook. */
export function verdict(info: QuadrantInfo, returns: AssetReturns): string | null {
  const known = info.assets.filter((a) => returns[a.name] != null)
  if (known.length < info.assets.length) return null
  const best = known.reduce((a, b) => (returns[b.name]! > returns[a.name]! ? b : a))
  const usual = info.assets.filter((a) => a.stance === 'Favoured').map((a) => inSentence(a.name))
  return best.stance === 'Favoured'
    ? `${best.name} did best over the past three months, as this mix would suggest.`
    : `${best.name} did best over the past three months. This mix has usually favoured ${usual.join(' and ')}.`
}
