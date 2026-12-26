export type Rgb = [number, number, number]

const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb

/** Channels from 0 to 1, as the graphics chip wants them. */
export const rgb = (hex: string): Rgb => parse(hex).map((v) => v / 255) as Rgb

export function mix(a: string, b: string, t: number): string {
  const [x, y] = [parse(a), parse(b)]
  const k = Math.max(0, Math.min(1, t))
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`
}

export const PAGE = '#0c1424'
export const UP = '#1fad9b'
export const DOWN = '#e8743f'

/** 0 for a quiet week, 1 once a move is two and a half times its usual size. */
export const strength = (timesUsual: number | null) => Math.min(1, (timesUsual ?? 0) / 2.5)

/** Tile fill. Dark enough at every step for white text. */
export function tileFill(size: number | null, timesUsual: number | null): string {
  if (!size) return '#2a3958'
  return mix('#2a3958', size > 0 ? '#00857a' : '#bb4a1c', strength(timesUsual))
}

/** Line colour for a market: grey-blue when quiet, teal or orange when not. */
export function lineTone(size: number | null, timesUsual: number | null): string {
  if (!size) return '#9fb0cf'
  return mix('#9fb0cf', size > 0 ? '#2fc4b0' : '#ff8248', 0.15 + 0.85 * strength(timesUsual))
}

export interface Sky {
  top: string
  mid: string
  horizon: string
  sun: string
}

const SKIES: Sky[] = [
  { top: '#1c0f1f', mid: '#4a1d30', horizon: '#b0502f', sun: '#ff7a45' }, // score 1
  { top: '#111b38', mid: '#33406f', horizon: '#c08a72', sun: '#ffc27a' }, // score 5.5
  { top: '#0b3158', mid: '#1d6690', horizon: '#9fd8dc', sun: '#fff1c4' }, // score 10
]

/** The backdrop score as weather: a red storm at 1, a clear blue morning at 10. */
export function skyFor(score: number | null): Sky {
  const t = (((score ?? 5.5) - 1) / 9) * 2
  const [a, b, k] = t < 1 ? [SKIES[0], SKIES[1], t] : [SKIES[1], SKIES[2], t - 1]
  return { top: mix(a.top, b.top, k), mid: mix(a.mid, b.mid, k), horizon: mix(a.horizon, b.horizon, k), sun: mix(a.sun, b.sun, k) }
}
