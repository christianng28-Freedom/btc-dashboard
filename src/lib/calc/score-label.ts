/** Every score runs from 0, a strong buy, to 100, a strong sell. These are its five zones. */
export const SCORE_ZONES = [
  { to: 15, label: 'Strong buy', color: '#25b9a5' },
  { to: 35, label: 'Buy', color: '#7bd8ca' },
  { to: 65, label: 'Neutral', color: '#c9d3e8' },
  { to: 85, label: 'Sell', color: '#ffb28c' },
  { to: 100, label: 'Strong sell', color: '#ff7d49' },
] as const

export function scoreLabel(score: number): { label: string; color: string } {
  const { label, color } = SCORE_ZONES.find((z) => score <= z.to) ?? SCORE_ZONES[SCORE_ZONES.length - 1]
  return { label, color }
}
