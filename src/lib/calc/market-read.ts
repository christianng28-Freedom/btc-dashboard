/**
 * Writes the "Today's read" text from fixed rules. No AI is involved: the same
 * numbers always produce the same words.
 *
 * A move only counts when it is at least half the size of that market's usual
 * week. Four gauges are then checked against stocks. For all four, falling
 * means easier conditions for risk assets.
 */

export interface ReadInput {
  /** Signed one-week move, already formatted for display without its sign. */
  size: number
  sizeText: string
  /** Multiple of the usual week, 1 = typical. */
  timesUsual: number
}

export type GaugeId = 'hy' | 'vix' | 'real10y' | 'dxy'

export interface MarketRead {
  headline: string
  detail: string
  stance: 'backed' | 'split' | 'not-backed' | 'quiet'
}

const MOVED = 0.5
const BIG = 2

const GAUGES: Record<GaugeId, { down: string; up: string; name: string }> = {
  hy: { down: 'high-yield spreads narrowed', up: 'high-yield spreads widened', name: 'high-yield spreads' },
  vix: { down: 'the VIX fell', up: 'the VIX rose', name: 'the VIX' },
  real10y: { down: 'the 10-year real yield fell', up: 'the 10-year real yield rose', name: 'the 10-year real yield' },
  dxy: { down: 'the dollar fell', up: 'the dollar rose', name: 'the dollar' },
}

const GAUGE_ORDER: GaugeId[] = ['hy', 'vix', 'real10y', 'dxy']

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

function sentence(s: string): string {
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`
}

export function composeRead(
  stocks: ReadInput | null,
  gauges: Partial<Record<GaugeId, ReadInput | null>>,
): MarketRead | null {
  if (!stocks) return null

  const seen = GAUGE_ORDER.flatMap((id) => {
    const g = gauges[id]
    return g ? [{ id, ...g }] : []
  })
  // Two gauges or fewer cannot confirm or contradict anything
  if (seen.length < 3) return null

  const eased = seen.filter((g) => g.timesUsual >= MOVED && g.size < 0)
  const tightened = seen.filter((g) => g.timesUsual >= MOVED && g.size > 0)
  const still = seen.filter((g) => g.timesUsual < MOVED)

  const stocksMoved = stocks.timesUsual >= MOVED
  const up = stocks.size > 0
  const big = stocks.timesUsual >= BIG

  let headline: string
  let stance: MarketRead['stance']

  if (!stocksMoved) {
    if (eased.length >= 2 && eased.length > tightened.length) {
      headline = 'Stocks barely moved this week, but conditions eased around them.'
      stance = 'split'
    } else if (tightened.length >= 2 && tightened.length > eased.length) {
      headline = 'Stocks barely moved this week, but conditions tightened around them.'
      stance = 'split'
    } else {
      headline = 'A quiet week: stocks and the main risk gauges barely moved.'
      stance = 'quiet'
      if (eased.length + tightened.length > 0) headline = 'A quiet week for stocks, with no clear message from the risk gauges.'
    }
  } else {
    const verb = up ? (big ? 'Stocks jumped this week' : 'Stocks rose this week') : big ? 'Stocks fell hard this week' : 'Stocks fell this week'
    const withMove = up ? eased : tightened
    const againstMove = up ? tightened : eased
    if (againstMove.length === 0 && withMove.length >= 3) {
      headline = `${verb}, and the risk gauges agree.`
      stance = 'backed'
    } else if (withMove.length > againstMove.length) {
      headline = `${verb}, and most of the risk gauges that moved agree.`
      stance = 'backed'
    } else if (againstMove.length > withMove.length) {
      headline = `${verb}, but the risk gauges do not back the move.`
      stance = 'not-backed'
    } else if (withMove.length === 0) {
      headline = `${verb}, but the main risk gauges barely moved.`
      stance = 'split'
    } else {
      headline = `${verb}, but the risk gauges are split.`
      stance = 'split'
    }
  }

  const parts = [
    stocksMoved
      ? `The S&P 500 ${up ? 'rose' : 'fell'} ${stocks.sizeText}, ${stocks.timesUsual.toFixed(1)} times its usual week.`
      : `The S&P 500 moved ${stocks.sizeText}, less than half its usual week.`,
  ]
  if (eased.length) parts.push(sentence(joinList(eased.map((g) => `${GAUGES[g.id].down} ${g.sizeText}`))))
  if (tightened.length) parts.push(sentence(joinList(tightened.map((g) => `${GAUGES[g.id].up} ${g.sizeText}`))))
  if (still.length) {
    parts.push(sentence(`${joinList(still.map((g) => GAUGES[g.id].name))} barely moved`))
  }

  return { headline, detail: parts.join(' '), stance }
}
