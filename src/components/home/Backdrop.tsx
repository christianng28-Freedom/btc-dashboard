import Link from 'next/link'
import type { Regime } from '@/lib/calc/regime'
import { mix, skyFor } from './color'
import { Figure, Note, Panel } from './ui'

const NEUTRAL = 5.5
const ROW = 'grid grid-cols-[8.75rem_minmax(0,1fr)_2.5rem] items-center gap-x-2 text-[13px] sm:grid-cols-[13rem_minmax(0,1fr)_2.75rem] sm:gap-x-3'

/** How each input moves the score from neutral to where it is, as a waterfall. */
export function Backdrop({ regime, className = '' }: { regime: Regime; className?: string }) {
  const steps: Array<{ c: Regime['components'][number]; from: number; to: number }> = []
  regime.components.forEach((c) => {
    const from = steps[steps.length - 1]?.to ?? NEUTRAL
    steps.push({ c, from, to: from + c.contribution })
  })
  const all = [NEUTRAL, ...steps.map((s) => s.to)]
  const lo = Math.min(...all) - 0.05
  const hi = Math.max(...all) + 0.05
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100
  const sky = skyFor(regime.score)
  return (
    <Panel from={mix(sky.top, sky.mid, 0.6)} to="#101a34" className={className}>
      <Figure heading big label="Backdrop for risk assets" value={regime.score.toFixed(1)} detail={`${regime.label}, where ${NEUTRAL} is neutral and 10 is best`} />
      <ul className="mt-4 space-y-0.5">
        {steps.map(({ c, from, to }, i) => (
          <li key={c.key} className={ROW}>
            <Link href={c.href} className="truncate text-white hover:underline">
              {c.label.replace(/, 10y less 2y| \(.*\)/, '')} <span className="hidden tabular-nums text-white/70 sm:inline">{c.display}</span>
            </Link>
            <span className="relative h-[26px]">
              <span className="absolute -inset-y-0.5 w-px bg-white/35" style={{ left: `${pct(NEUTRAL)}%` }} />
              <span
                className={`scrub-grow absolute inset-y-1 min-w-[3px] rounded ${c.contribution >= 0 ? 'origin-left bg-[#35d0b8]' : 'origin-right bg-[#ff8a5c]'}`}
                style={{ left: `${pct(Math.min(from, to))}%`, width: `${pct(Math.max(from, to)) - pct(Math.min(from, to))}%` }}
              />
              {/* Carries the running total down to the next bar, and marks where it ends up */}
              <span className={`absolute -translate-x-1/2 ${i === steps.length - 1 ? 'inset-y-0 w-1 rounded-full bg-white' : 'top-1/2 h-7 w-px bg-white/30'}`} style={{ left: `${pct(to)}%` }} />
            </span>
            <span className="text-right font-semibold tabular-nums text-white">
              {c.contribution >= 0 ? '+' : '\u2212'}
              {Math.abs(c.contribution).toFixed(2)}
            </span>
          </li>
        ))}
      </ul>
      <Note className="mt-auto pt-3 text-white/70!">
        From neutral, the thin line on the left, to today&apos;s score, the white mark.
        {regime.missing.length > 0 && ` Left out because the source did not respond: ${regime.missing.join(', ')}.`}
      </Note>
    </Panel>
  )
}

/** The fixed example mix that goes with the score. */
export function ExampleMix({ regime }: { regime: Regime }) {
  const parts = (Object.entries(regime.mix) as Array<[string, number]>).sort((a, b) => b[1] - a[1])
  const [name, share] = parts[0]
  return (
    <Panel from="#1b4368" to="#101b34">
      <Figure heading big label="Example mix" value={`${share}%`} detail={`in ${name}, for a ${regime.label.toLowerCase()} backdrop`} />
      <dl className="my-auto space-y-2.5 pt-4 text-[13px]">
        {parts.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[4.75rem_minmax(0,1fr)_2.25rem] items-center gap-2">
            <dt className="text-white capitalize">{k}</dt>
            <dd className="col-start-3 row-start-1 text-right font-semibold tabular-nums text-white">{v}%</dd>
            <dd className="col-start-2 row-start-1 h-7" aria-hidden>
              <span className="scrub-grow block h-full origin-left rounded bg-[#8cc4ff]" style={{ width: `${(v / share) * 100}%` }} />
            </dd>
          </div>
        ))}
      </dl>
      <Note className="mt-3 text-white/70!">A fixed table keyed to the score. Not advice.</Note>
    </Panel>
  )
}
