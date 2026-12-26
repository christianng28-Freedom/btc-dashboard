/**
 * The market backdrop score: 1 (hostile to risk assets) to 10 (supportive).
 *
 * Seven inputs, each scaled between two fixed bounds and weighted. Inputs that
 * are missing are left out and the remaining weights are scaled up, so a dead
 * feed never turns into a fake "neutral" reading.
 */

export type RegimeKey = 'vix' | 'hySpread' | 'curve' | 'm2' | 'cpi' | 'realYield' | 'netLiquidity'

export type RegimeInputs = Record<RegimeKey, number | null>

interface ComponentSpec {
  key: RegimeKey
  label: string
  weight: number
  /** Value that scores worst and value that scores best. */
  worst: number
  best: number
  unit: 'index' | 'bps' | 'pct' | 'usdBn'
  href: string
}

// Units matter here: the high-yield spread is in basis points (355, not 3.55).
export const REGIME_COMPONENTS: ComponentSpec[] = [
  { key: 'vix',          label: 'Volatility (VIX)',        weight: 0.17, worst: 45,   best: 10,   unit: 'index', href: '/global/equities' },
  { key: 'hySpread',     label: 'High-yield spread',       weight: 0.17, worst: 850,  best: 250,  unit: 'bps',   href: '/global/rates' },
  { key: 'netLiquidity', label: 'Fed net liquidity, week', weight: 0.16, worst: -200, best: 200,  unit: 'usdBn', href: '/global/liquidity' },
  { key: 'curve',        label: 'Yield curve, 10y less 2y', weight: 0.13, worst: -150, best: 150, unit: 'bps',   href: '/global/rates' },
  { key: 'cpi',          label: 'Inflation (CPI)',         weight: 0.13, worst: 10,   best: 0,    unit: 'pct',   href: '/global/economic' },
  { key: 'realYield',    label: '10-year real yield',      weight: 0.13, worst: 3.5,  best: -1.5, unit: 'pct',   href: '/global/rates' },
  { key: 'm2',           label: 'US money supply (M2)',    weight: 0.11, worst: -5,   best: 15,   unit: 'pct',   href: '/global/liquidity' },
]

export interface RegimeComponent {
  key: RegimeKey
  label: string
  href: string
  value: number
  display: string
  /** Share of the score after missing inputs are removed, 0–100. */
  weightPct: number
  /** Points this input adds to or takes from a neutral 5.5. */
  contribution: number
}

export interface RegimeMix {
  equities: number
  treasuries: number
  bitcoin: number
  gold: number
  cash: number
}

export interface Regime {
  score: number
  label: string
  components: RegimeComponent[]
  missing: string[]
  mix: RegimeMix
}

const BANDS: Array<{ min: number; label: string; mix: RegimeMix }> = [
  { min: 9, label: 'Euphoric',  mix: { equities: 60, treasuries: 5,  bitcoin: 20, gold: 10, cash: 5 } },
  { min: 7, label: 'Risk-on',   mix: { equities: 55, treasuries: 15, bitcoin: 15, gold: 10, cash: 5 } },
  { min: 5, label: 'Balanced',  mix: { equities: 40, treasuries: 25, bitcoin: 10, gold: 10, cash: 15 } },
  { min: 3, label: 'Defensive', mix: { equities: 20, treasuries: 35, bitcoin: 5,  gold: 15, cash: 25 } },
  { min: 0, label: 'Crisis',    mix: { equities: 5,  treasuries: 35, bitcoin: 5,  gold: 15, cash: 40 } },
]

export const REGIME_BAND_EDGES = [3, 5, 7, 9]

function displayValue(v: number, unit: ComponentSpec['unit']): string {
  const signed = (s: string) => (v > 0 ? `+${s}` : s)
  switch (unit) {
    case 'index':
      return v.toFixed(1)
    case 'bps':
      return `${Math.round(v)} bps`
    case 'pct':
      return `${v.toFixed(1)}%`
    case 'usdBn':
      return signed(`$${Math.round(v)}bn`).replace('$-', '-$')
  }
}

export function computeRegime(inputs: RegimeInputs): Regime | null {
  const present = REGIME_COMPONENTS.filter((c) => inputs[c.key] != null)
  const totalWeight = present.reduce((s, c) => s + c.weight, 0)
  // With less than 60% of the weight available the score would mostly reflect
  // which feeds happened to work.
  if (totalWeight < 0.6) return null

  const components = present.map((c) => {
    const value = inputs[c.key] as number
    const scaled = Math.max(0, Math.min(1, (value - c.worst) / (c.best - c.worst)))
    const weight = c.weight / totalWeight
    return {
      key: c.key,
      label: c.label,
      href: c.href,
      value,
      display: displayValue(value, c.unit),
      weightPct: weight * 100,
      contribution: 9 * weight * (scaled - 0.5),
    }
  })

  const raw = 5.5 + components.reduce((s, c) => s + c.contribution, 0)
  const score = Math.round(raw * 10) / 10
  const band = BANDS.find((b) => score >= b.min) ?? BANDS[BANDS.length - 1]

  return {
    score,
    label: band.label,
    components: components.sort((a, b) => b.contribution - a.contribution),
    missing: REGIME_COMPONENTS.filter((c) => inputs[c.key] == null).map((c) => c.label),
    mix: band.mix,
  }
}

// ── Growth and inflation ────────────────────────────────────────────────────

export type Quadrant = 'goldilocks' | 'reflation' | 'stagflation' | 'deflation'

export interface GrowthInflation {
  quadrant: Quadrant
  growthUp: boolean
  inflationUp: boolean
  /** Changes over about three months, in percentage points. */
  unemploymentChange: number
  inflationChange: number
  curveBps: number
}

/**
 * Three-month trends, because one month of CPI or jobs data is mostly noise.
 * Growth counts as holding up when unemployment has not risen by more than 0.2
 * points and the curve is not clearly inverted.
 */
export function computeGrowthInflation(params: {
  curveBps: number | null
  unemploymentChange: number | null
  inflationChange: number | null
}): GrowthInflation | null {
  const { curveBps, unemploymentChange, inflationChange } = params
  if (curveBps == null || unemploymentChange == null || inflationChange == null) return null
  const growthUp = curveBps > -25 && unemploymentChange <= 0.2 + 1e-9
  const inflationUp = inflationChange > 0.1
  const quadrant: Quadrant = growthUp
    ? inflationUp
      ? 'reflation'
      : 'goldilocks'
    : inflationUp
      ? 'stagflation'
      : 'deflation'
  return { quadrant, growthUp, inflationUp, unemploymentChange, inflationChange, curveBps }
}
