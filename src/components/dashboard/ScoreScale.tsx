'use client'
import { type Tone, Tile } from '@/components/look/tiles'
import { SCORE_ZONES } from '@/lib/calc/score-label'

/**
 * Scores run from 0, a strong buy, to 100, a strong sell. The dial and the rows
 * below draw them the same way on every tab: teal pulls to buy, orange to sell.
 */

const clamp = (v: number) => Math.max(0, Math.min(100, v))

/** A point on the dial, whose half circle is 200 wide with its centre at (110, 110). */
const onArc = (score: number, r: number) => {
  const a = Math.PI * (1 - clamp(score) / 100)
  return [110 + r * Math.cos(a), 110 - r * Math.sin(a)] as const
}

export function ScoreDial({
  score,
  name,
  text,
  zones = SCORE_ZONES,
  className = '',
}: {
  score: number | null
  /** What is scored, for screen readers. */
  name: string
  /** What to write on the dial when it does not show a score out of 100. */
  text?: string
  zones?: ReadonlyArray<{ to: number; label: string; color: string }>
  className?: string
}) {
  const zone = score == null ? null : zones.find((z) => score <= z.to) ?? zones[zones.length - 1]
  const [mx, my] = onArc(score ?? 50, 92)
  return (
    <svg viewBox="0 0 220 132" className={`w-full overflow-visible ${className}`} role="img" aria-label={zone ? `${name}: ${text ?? `${Math.round(score!)} out of 100`}, ${zone.label.toLowerCase()}` : `${name}: waiting for figures`}>
      {zones.map((z, i) => {
        const from = i ? zones[i - 1].to : 0
        const [a, b] = [onArc(from + (i ? 0.9 : 0), 92), onArc(z.to - (z.to < 100 ? 0.9 : 0), 92)]
        const here = zone?.label === z.label
        return <path key={z.label} d={`M${a[0]} ${a[1]}A92 92 0 0 1 ${b[0]} ${b[1]}`} fill="none" stroke={z.color} strokeWidth={here ? 17 : 11} opacity={zone && !here ? 0.42 : 1} />
      })}
      {zone && (
        <>
          <circle cx={mx} cy={my} r="17" fill={zone.color} opacity="0.35" />
          <circle cx={mx} cy={my} r="10" fill="#fff" stroke="#0c1424" strokeWidth="3" />
        </>
      )}
      <text x="110" y="98" textAnchor="middle" className="fill-white font-(family-name:--font-display) font-bold" fontSize={text && text.length > 3 ? 44 : 58} letterSpacing="-1.5">{zone ? text ?? Math.round(score!) : '…'}</text>
      <text x="110" y="124" textAnchor="middle" className="font-semibold" fontSize="18" fill={zone?.color ?? '#c9d3e8'}>{zone?.label ?? 'Waiting'}</text>
    </svg>
  )
}

export interface ScoreInput {
  label: string
  /** Null when the input is unavailable and left out of the total. */
  score: number | null
  weight: string
}

/** What each input pulls towards: a bar from the middle, left to buy or right to sell. */
export function ScoreInputs({ inputs }: { inputs: ScoreInput[] }) {
  if (!inputs.length) return null
  return (
    <div role="table" aria-label="What makes up the score" className="text-[13px]">
      <div role="row" className="mb-1.5 grid grid-cols-[minmax(6.5rem,10rem)_1fr_1.75rem_2.5rem] items-center gap-x-3 text-xs text-white/70">
        <span role="columnheader" className="sr-only">Input</span>
        <span role="columnheader" className="col-start-2 flex justify-between"><span>← Buy</span><span>Sell →</span></span>
        <span role="columnheader" className="sr-only">Score</span>
        <span role="columnheader" className="col-start-4 text-right">Weight</span>
      </div>
      {inputs.map(({ label, score, weight }) => {
        const at = clamp(score ?? 50)
        const buy = at < 50
        return (
          <div role="row" key={label} className="grid min-h-8 grid-cols-[minmax(6.5rem,10rem)_1fr_1.75rem_2.5rem] items-center gap-x-3">
            <span role="rowheader" className="leading-tight text-white/90">{label}</span>
            {score == null ? (
              <span role="cell" className="text-white/70">No figures, so left out of the score</span>
            ) : (
              <span role="cell" aria-hidden className="relative block h-3 rounded-full bg-white/8">
                <span className="absolute inset-y-[-4px] left-1/2 w-px bg-white/45" />
                <span
                  className="absolute inset-y-0"
                  style={
                    buy
                      ? { right: '50%', width: `${50 - at}%`, borderRadius: '99px 0 0 99px', background: 'linear-gradient(to left, #25b9a555, #35cdb8)' }
                      : { left: '50%', width: `${at - 50}%`, borderRadius: '0 99px 99px 0', background: 'linear-gradient(to right, #ff7d4955, #ff8d5e)' }
                  }
                />
              </span>
            )}
            <span role="cell" className="text-right font-semibold text-white tabular-nums">{score == null ? '' : Math.round(score)}</span>
            <span role="cell" className="text-right text-white/70 tabular-nums">{weight}</span>
          </div>
        )
      })}
    </div>
  )
}

/** A tab's own score, with what each input adds to it. */
export function ScoreTile({ tone, name, score, inputs, note, className }: { tone: Tone; name: string; score: number | null; inputs: ScoreInput[]; note: string; className?: string }) {
  return (
    <Tile tone={tone} className={className}>
      <div className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex flex-col items-center text-center">
          <h2 className="text-sm text-white/80">{name}</h2>
          <ScoreDial score={score} name={name} className="mt-4 max-w-[290px]" />
          <p className="mt-4 max-w-[40ch] text-xs leading-relaxed text-white/75">0 is a strong buy and 100 a strong sell. {note}</p>
        </div>
        <ScoreInputs inputs={inputs} />
      </div>
    </Tile>
  )
}
