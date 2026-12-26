'use client'
import { mix } from '@/components/home/color'
import { shortDollars } from '@/components/look/series'
import { Tile, type TONES } from '@/components/look/tiles'
import { calcAllFractions, type KellyFraction, SCENARIOS, type SensitivityCell } from '@/lib/calc/kelly'

/** The same five sizes everywhere, in the order `calcAllFractions` returns them. */
export const SIZES = ['Full Kelly', 'Half Kelly', 'Quarter Kelly', 'Eighth Kelly', 'Capped at 10%'] as const

/** Which size goes with each attitude to risk. */
export const RISKS = [
  { key: 'conservative', label: 'Cautious', size: 3 },
  { key: 'moderate', label: 'Balanced', size: 1 },
  { key: 'aggressive', label: 'Bold', size: 0 },
] as const
export type Risk = (typeof RISKS)[number]['key']

const percent = (v: number, digits = 0) => `${v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(digits)}%`
const chance = (p: number) => (p < 0.0001 ? '<0.01%' : p < 0.01 ? percent(p, 2) : percent(p))
const tones: Array<keyof typeof TONES> = ['ember', 'gold', 'teal', 'ocean', 'violet']

/** One tile per size: how much to hold, and what that has meant in the model. */
export function SizeTiles({ fractions, chosen }: { fractions: KellyFraction[]; chosen: number }) {
  return fractions.map((f, i) => (
    <Tile key={f.label} tone={tones[i]} className={i === chosen ? 'ring-2 ring-white/80' : ''}>
      <h3 className="text-sm text-white/85">{SIZES[i]}</h3>
      <p className="mt-1 font-(family-name:--font-display) text-4xl font-bold tracking-tight text-white tabular-nums [font-stretch:112%]">{percent(f.allocation)}</p>
      <p className="mt-0.5 text-sm text-white/85">{f.allocation < 0 ? 'Hold none' : `${shortDollars(f.dollarAmount)} in Bitcoin`}</p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/30" aria-hidden>
        <div className="h-full rounded-full bg-white/85" style={{ width: `${Math.max(0, Math.min(1, f.allocation)) * 100}%` }} />
      </div>
      <dl className="mt-4 space-y-1.5 border-t border-white/12 pt-3 text-[13px]">
        {[
          ['Growth a year', percent(f.expectedGrowthRate, 1)],
          ['Largest fall', percent(f.estimatedMaxDrawdown)],
          ['Years to 10×', f.yearsTo10x === Infinity ? 'Never' : f.yearsTo10x.toFixed(1)],
          ['Chance of ruin', chance(f.probabilityOfRuin)],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2">
            <dt className="text-white/75">{k}</dt>
            <dd className="font-semibold whitespace-nowrap text-white tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 h-5 text-[13px] font-semibold text-white">{i === chosen ? '✓ Fits your risk level' : f.allocation > 1 ? '▲ Needs borrowing' : ''}</p>
    </Tile>
  ))
}

export const CASES = [
  { key: 'bull', label: 'Bull', color: '#3fcbb7' },
  { key: 'base', label: 'Base', color: '#7db4ff' },
  { key: 'bear', label: 'Bear', color: '#ff8a5c' },
] as const

/** What each size comes to if the future is good, middling or bad. */
export function CaseBars({ safeRate, portfolio }: { safeRate: number; portfolio: number }) {
  const cases = CASES.map((c) => ({ ...c, sizes: calcAllFractions({ expectedReturn: SCENARIOS[c.key].expectedReturn / 100, volatility: SCENARIOS[c.key].volatility / 100, riskFreeRate: safeRate, portfolioSize: portfolio }) }))
  const most = Math.max(1.05, ...cases.flatMap((c) => c.sizes.map((s) => s.allocation)))
  const at = (v: number) => `${(Math.max(0, v) / most) * 100}%`
  return (
    <div>
      <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-white/85">
        {CASES.map((c) => (
          <li key={c.key} className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: c.color }} />
            <span><span className="font-semibold text-white">{c.label}</span>, {SCENARIOS[c.key].expectedReturn}% growth, {SCENARIOS[c.key].volatility}% volatility</span>
          </li>
        ))}
      </ul>
      <div className="relative mt-7 grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-4 sm:grid-cols-[8rem_1fr]">
        {SIZES.map((size, i) => (
          <div key={size} className="contents">
            <span className="self-center text-sm text-white/85">{size}</span>
            <div className="mr-14 space-y-[3px]">
              {cases.map((c) => (
                <div key={c.key} className="flex items-center gap-2">
                  <span className="h-3 min-w-0.5 rounded-r-[4px]" style={{ width: at(c.sizes[i].allocation), background: c.color }} />
                  <span className="relative z-1 text-xs font-semibold text-white tabular-nums [text-shadow:0_0_3px_#2a1f5c,0_0_3px_#2a1f5c,0_0_3px_#2a1f5c]">{percent(c.sizes[i].allocation)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="pointer-events-none absolute inset-y-0 right-14 left-[7.5rem] sm:left-[9rem]" aria-hidden>
          <div className="absolute -top-5 bottom-0 border-l border-dashed border-white/60" style={{ left: at(1) }}>
            <span className="absolute -top-1 right-1.5 text-xs whitespace-nowrap text-white/85">All you have</span>
          </div>
        </div>
      </div>
    </div>
  )
}

const STEPS = [-10, -5, 0, 5, 10]

/** How far the answer moves when the two guesses behind it are a little off. */
export function WrongGuess({ grid, growth, volatility }: { grid: SensitivityCell[]; growth: number; volatility: number }) {
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-1">
      <table className="w-full min-w-[22rem] table-fixed border-separate border-spacing-[3px] text-center text-sm tabular-nums">
        <thead>
          <tr>
            <td className="w-20" />
            <th colSpan={5} className="pb-1 text-[13px] font-normal text-white/75">If volatility is</th>
          </tr>
          <tr>
            <th className="text-left text-[13px] font-normal text-white/75">Growth</th>
            {STEPS.map((s) => <th key={s} className={`pb-1 text-[13px] ${s ? 'font-normal text-white/75' : 'font-semibold text-white'}`}>{(volatility + s).toFixed(0)}%</th>)}
          </tr>
        </thead>
        <tbody>
          {STEPS.map((r, i) => (
            <tr key={r}>
              <th className={`text-left text-[13px] ${r ? 'font-normal text-white/75' : 'font-semibold text-white'}`}>{(growth + r).toFixed(0)}%</th>
              {STEPS.map((v, j) => {
                const k = grid[i * 5 + j].kellyPct / 100
                return (
                  <td key={v} className={`h-15 rounded-md font-semibold text-white ${r || v ? '' : 'ring-2 ring-white'}`} style={{ background: k > 1 ? '#a34d2b' : k <= 0 ? '#2b3350' : mix('#17324f', '#1c8c7f', Math.min(1, k)) }}>
                    {volatility + v <= 0 ? 'n/a' : <>{k > 1 && <span aria-label="needs borrowing">▲ </span>}{percent(k)}</>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
