/**
 * Format a number as a USD price string.
 * e.g. 84350.12 -> "$84,350.12"
 */
export function formatPrice(n: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n)
}

/**
 * Format a number with thousands separators.
 * e.g. 1234567 -> "1,234,567"
 */
export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(n))
}

/**
 * Format a hash rate in EH/s.
 * e.g. 600_000_000_000_000_000_000 -> "600 EH/s"
 */
export function formatHashRate(n: number): string {
  // n is in H/s
  const eh = n / 1e18
  if (eh >= 1) {
    return `${eh.toFixed(0)} EH/s`
  }
  const ph = n / 1e15
  if (ph >= 1) {
    return `${ph.toFixed(0)} PH/s`
  }
  const th = n / 1e12
  return `${th.toFixed(0)} TH/s`
}

/**
 * Format a satoshi amount as a BTC string.
 * e.g. 42100 sats -> "0.00042100 BTC"
 */
export function formatSats(sats: number): string {
  const btc = sats / 1e8
  return `${btc.toFixed(8)} BTC`
}

/** Fixed decimals with a sign, and no sign on a value that rounds to zero. */
export function signed(v: number, digits: number, unit = ''): string {
  const body = Math.abs(v).toFixed(digits)
  const sign = Number(body) === 0 ? '' : v > 0 ? '+' : '\u2212'
  return `${sign}${body}${unit}`
}

/** Chart axis labels, with only the decimals the gridlines need: 2.4%, 2.6%, or 97.5, 100.0. */
export const axisPercent = (v: number, digits: number) => `${axisNumber(v, digits)}%`
export const axisNumber = (v: number, digits: number) => `${v < 0 ? '\u2212' : ''}${Math.abs(v).toFixed(digits)}`

/** "Extreme Fear" as "Extreme fear". */
export const sentence = (text: string) => text.charAt(0) + text.slice(1).toLowerCase()
