import type { Point } from './series-stats'

/**
 * The New York Fed's yield curve model: the chance that the US is in recession
 * twelve months from now, from the gap between the 10-year Treasury yield and
 * the 3-month bill. The weights are the ones it publishes with its own chart
 * (fitted on 1959 to 2009), so this gives the same figures it does.
 * https://www.newyorkfed.org/research/capital_markets/ycfaq
 */
const CONSTANT = -0.5333
const WEIGHT = -0.633

/** The share of a normal distribution below z (Abramowitz and Stegun 26.2.17). */
function normalBelow(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const tail =
    (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) *
    t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return z < 0 ? tail : 1 - tail
}

/** A bill's yield on the same basis as a bond's, from the discount it is quoted at. */
const bondEquivalent = (discount: number) => (100 * ((365 * discount) / 100)) / (360 - (91 * discount) / 100)

/**
 * The chance of recession in percent, dated at the month it is about: a year
 * after the yields it comes from. Both inputs are monthly averages.
 */
export function recessionOdds(tenYear: Point[], bill: Point[]): Point[] {
  const bills = new Map(bill.map((p) => [p.date, p.value]))
  return tenYear.flatMap((p) => {
    const discount = bills.get(p.date)
    if (discount == null) return []
    const odds = normalBelow(CONSTANT + WEIGHT * (p.value - bondEquivalent(discount))) * 100
    return [{ date: `${Number(p.date.slice(0, 4)) + 1}${p.date.slice(4)}`, value: Math.round(odds * 10) / 10 }]
  })
}
