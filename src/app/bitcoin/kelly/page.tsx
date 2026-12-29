'use client'
import { useDeferredValue, useMemo, useState } from 'react'
import { buttonClass, Figure, Segmented } from '@/components/home/ui'
import { CASES, CaseBars, type Risk, RISKS, SIZES, SizeTiles, WrongGuess } from '@/components/kelly/Results'
import { Chip, NumberField, saveFile } from '@/components/look/fields'
import { axisDollars, dollars, shortDollars } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import type { SceneRidge } from '@/components/look/TabScene'
import { Tile } from '@/components/look/tiles'
import { TimeChart } from '@/components/look/TimeChart'
import { useExtendedHistory } from '@/hooks/useExtendedHistory'
import { useRatesData } from '@/hooks/useRatesData'
import { growthAYear, volatility as volatilityOf } from '@/lib/calc/returns'
import { calcAllFractions, calcKellyFraction, calcSensitivityGrid, generateCSV, type KellyInputs, type MonteCarloResult, runMonteCarlo, SCENARIOS } from '@/lib/calc/kelly'

const RUNS = [
  { label: 'Full', times: 1 },
  { label: 'Half', times: 0.5 },
  { label: 'Quarter', times: 0.25 },
] as const
type Run = (typeof RUNS)[number]['label']
const YEARS = 10

/** The share of simulated futures that end below each line, worst first. */
const OUTCOMES = [
  { key: 'p10', name: 'bottom tenth', color: '#ff8a5c' },
  { key: 'p25', name: 'bottom quarter', color: '#f3b98a' },
  { key: 'p50', name: 'middle', color: '#ffe2b0' },
  { key: 'p75', name: 'top quarter', color: '#93d8b4' },
  { key: 'p90', name: 'top tenth', color: '#3fcbb7' },
] as const

const START = { growth: 50, safe: null as number | null, volatility: 75, portfolio: 1_000_000 }
const whole = (v: number) => dollars(Math.round(v))
const gain = (v: number, from: number) => {
  const g = (v / from - 1) * 100
  return `${g < 0 ? '−' : '+'}${Math.abs(g).toLocaleString('en-US', { maximumFractionDigits: 0 })}%`
}

export default function KellyPage() {
  const rates = useRatesData().data
  const { candles } = useExtendedHistory()
  const [growth, setGrowth] = useState(START.growth)
  const [typedSafe, setSafe] = useState(START.safe)
  const [volatility, setVolatility] = useState(START.volatility)
  const [portfolio, setPortfolio] = useState(START.portfolio)
  const [risk, setRisk] = useState<Risk>('moderate')
  const [run, setRun] = useState<Run>('Half')
  const [log, setLog] = useState(true)

  // The safe rate follows the Fed's until the reader types one
  const fed = rates?.keyRates.latest.fedFunds.value
  const safe = typedSafe ?? fed ?? 4.5
  const now = useMemo((): KellyInputs => ({ expectedReturn: growth / 100, riskFreeRate: safe / 100, volatility: volatility / 100, portfolioSize: portfolio }), [growth, safe, volatility, portfolio])
  // Ten thousand futures take a moment, so typing never waits for them
  const inputs = useDeferredValue(now)
  const times = useDeferredValue(RUNS.find((r) => r.label === run)!.times)

  const full = calcKellyFraction(now)
  const fractions = useMemo(() => calcAllFractions(now), [now])
  const grid = useMemo(() => calcSensitivityGrid(now), [now])
  const futures = useMemo(() => runMonteCarlo(inputs, times, { years: YEARS }), [inputs, times])
  const end = futures[YEARS]
  const chosen = RISKS.find((r) => r.key === risk)!.size

  const actual = useMemo(() => volatilityOf(candles, 365).at(-1)?.value, [candles])
  const grew = useMemo(() => growthAYear(candles, 4), [candles])

  const [today] = useState(() => new Date())
  const dated = useMemo(() => {
    const day = (y: number) => new Date(Date.UTC(today.getFullYear() + y, today.getMonth(), today.getDate())).toISOString().slice(0, 10)
    return (key: Exclude<keyof MonteCarloResult, 'year'>) => futures.map((f) => ({ date: day(f.year), value: f[key] }))
  }, [futures, today])
  const ridges = useMemo((): SceneRidge[] => OUTCOMES.map((o) => ({ name: o.name, color: o.color, change: null, value: shortDollars(end[o.key]), series: dated(o.key).map((p): [string, number] => [p.date, p.value]) })), [dated, end])
  const ribbons = useMemo(() => {
    const [p10, p25, p75, p90] = [dated('p10'), dated('p25'), dated('p75'), dated('p90')]
    return [
      { name: 'Eight in ten futures', color: '#7f9bea', opacity: 0.2, data: p10.map((p, i) => ({ date: p.date, lo: p.value, hi: p90[i].value })) },
      { name: 'Half of all futures', color: '#7f9bea', opacity: 0.32, data: p25.map((p, i) => ({ date: p.date, lo: p.value, hi: p75[i].value })) },
    ]
  }, [dated])

  const scenario = CASES.find((c) => SCENARIOS[c.key].expectedReturn === growth && SCENARIOS[c.key].volatility === volatility)?.key
  const reset = () => {
    setGrowth(START.growth)
    setSafe(START.safe)
    setVolatility(START.volatility)
    setPortfolio(START.portfolio)
    setRisk('moderate')
    setRun('Half')
    setLog(true)
  }

  return (
    <TabPage
      tab="kelly"
      title="Kelly criterion"
      lead={
        full > 0
          ? `How much to hold. On these guesses the formula says ${(full * 100).toFixed(0)}% of a portfolio, and half of that is the usual ceiling.`
          : 'How much to hold. On these guesses the formula says none.'
      }
      ridges={ridges}
      years={YEARS}
      shared
      caption={`${shortDollars(portfolio)} over ten years, at ${run.toLowerCase()} Kelly, in 10,000 simulated futures.`}
      figuresNote="Your guesses, next to what Bitcoin has done."
      figures={[
        { label: 'Your size', value: fractions[chosen].allocation < 0 ? 'None' : `${(fractions[chosen].allocation * 100).toFixed(0)}%`, detail: `${SIZES[chosen]}${fractions[chosen].allocation > 0 ? `, ${shortDollars(fractions[chosen].dollarAmount)}` : ''}` },
        { label: 'Middle outcome', value: shortDollars(end.p50), detail: `After ten years at ${run.toLowerCase()} Kelly` },
        { label: 'Poor outcome', value: shortDollars(end.p10), detail: 'One future in ten ends below it' },
        { label: 'Actual growth', value: grew == null ? undefined : `${grew.toFixed(0)}%`, detail: `A year, over the past four. You guess ${growth}%` },
        { label: 'Actual volatility', value: actual == null ? undefined : `${actual.toFixed(0)}%`, detail: `Over the past year. You guess ${volatility}%` },
        { label: 'Safe rate', value: `${safe.toFixed(2)}%`, detail: typedSafe != null ? 'Your own figure' : fed == null ? 'What cash would earn' : 'The Fed’s rate today' },
      ]}
    >
      <Group
        title="Your guesses"
        grid=""
        aside={
          <div className="flex gap-2">
            <button onClick={() => saveFile('btc-kelly-criterion.csv', generateCSV(now, fractions, futures, grid))} className={buttonClass}>Save as CSV</button>
            <button onClick={reset} className={buttonClass}>Reset</button>
          </div>
        }
      >
        <Tile tone="navy">
          <div className="flex flex-wrap gap-x-12 gap-y-4">
            <div>
              <p className="text-sm text-white/80">Start from</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CASES.map((c) => (
                  <Chip key={c.key} on={scenario === c.key} color={c.color} onClick={() => { setGrowth(SCENARIOS[c.key].expectedReturn); setVolatility(SCENARIOS[c.key].volatility) }}>{c.label} case</Chip>
                ))}
                {!scenario && <span className="flex min-h-8 items-center px-2 text-sm text-white/80">Your own</span>}
              </div>
            </div>
            <div>
              <p className="text-sm text-white/80">Attitude to risk</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {RISKS.map((r) => <Chip key={r.key} on={r.key === risk} onClick={() => setRisk(r.key)}>{r.label}</Chip>)}
              </div>
            </div>
          </div>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <NumberField label="Bitcoin’s growth a year" suffix="%" value={growth} onChange={setGrowth} step={5} min={-50} max={200} hint="Most guesses fall between 15 and 80%" />
            <NumberField label="Its volatility" suffix="%" value={volatility} onChange={setVolatility} step={5} min={10} max={200} hint={actual ? `${actual.toFixed(0)}% over the past year, usually 50 to 90%` : 'Usually 50 to 90%'} />
            <NumberField label="Safe rate" suffix="%" value={safe} onChange={setSafe} step={0.25} min={0} max={20} digits={2} hint={fed == null ? 'What cash would earn' : typedSafe == null ? 'The Fed’s rate today' : `The Fed’s rate is ${fed.toFixed(2)}%`} />
            <NumberField label="Your portfolio" prefix="$" value={portfolio} onChange={setPortfolio} step={50_000} min={100} max={100_000_000} />
          </div>
          <p className="mt-5 border-t border-white/12 pt-4 text-sm leading-relaxed text-white/85">
            The formula: growth above the safe rate, divided by volatility squared. Here ({growth}% − {safe.toFixed(2)}%) ÷ {volatility}%² = <span className="font-semibold text-white">{(full * 100).toFixed(1).replace('-', '−')}%</span>.
          </p>
        </Tile>
      </Group>

      <Group title="How much to hold" note="Full Kelly grows fastest on paper. Smaller sizes trade some growth for a calmer ride." grid="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <SizeTiles fractions={fractions} chosen={chosen} />
        {full > 1 && (
          <Tile tone="ember" className="col-span-full">
            <h3 className="font-semibold text-white">▲ Full Kelly would mean borrowing</h3>
            <p className="mt-1 max-w-[90ch] text-sm leading-relaxed text-white/85">At {(full * 100).toFixed(0)}% it is more than the whole portfolio. Borrowing makes losses larger and can end in a forced sale, and the formula leaves out interest, margin calls and sudden crashes.</p>
          </Tile>
        )}
        <p className="col-span-full text-xs text-white/70">Largest fall and chance of ruin are rough estimates from the same formula. Real falls can be deeper.</p>
      </Group>

      <Group title="Ten thousand futures" nav="Futures" grid="" aside={<Segmented label="Size" options={RUNS.map((r) => r.label)} value={run} onChange={setRun} />}>
        <Tile tone="ocean">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <Figure big heading label={`Middle outcome after ten years at ${run.toLowerCase()} Kelly`} value={shortDollars(end.p50)} detail={`${gain(end.p50, inputs.portfolioSize)} on ${shortDollars(inputs.portfolioSize)}`} />
            <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
              <Figure label="▼ One in ten ends below" value={shortDollars(end.p10)} detail={gain(end.p10, inputs.portfolioSize)} />
              <Figure label="▲ One in ten ends above" value={shortDollars(end.p90)} detail={gain(end.p90, inputs.portfolioSize)} />
              <Chip on={log} onClick={() => setLog((x) => !x)}>Log scale</Chip>
            </div>
          </div>
          <div className="mt-4">
            <TimeChart
              label="Simulated value of the portfolio"
              lines={[
                { name: 'Top tenth', data: dated('p90'), color: '#3fcbb7', dashed: true },
                { name: 'Middle', data: dated('p50'), color: '#ffe2b0', bold: true },
                { name: 'Bottom tenth', data: dated('p10'), color: '#ff8a5c', dashed: true },
              ]}
              ribbons={ribbons}
              fit
              log={log && end.p10 > 0}
              height={380}
              format={whole}
              axis={axisDollars}
              marks={[{ y: portfolio, label: 'Where you start' }]}
            />
          </div>
          <p className="mt-3 text-xs text-white/75">Monthly steps, topped back up to the same share each month. Swings follow a bell curve, so real crashes can be worse.</p>
        </Tile>
      </Group>

      <Group title="If the guesses are wrong" nav="If wrong" grid="grid gap-3 sm:gap-4 xl:grid-cols-2">
        <Tile tone="steel">
          <h3 className="mb-4 text-sm text-white/85">Full Kelly, with growth and volatility a little off</h3>
          <WrongGuess grid={grid} growth={growth} volatility={volatility} />
          <p className="mt-auto pt-4 text-xs text-white/75">Your guess is outlined. ▲ marks anything over 100%, which would need borrowing.</p>
        </Tile>
        <Tile tone="violet">
          <h3 className="mb-3 text-sm text-white/85">Each size in the three cases</h3>
          <CaseBars safeRate={safe / 100} portfolio={portfolio} />
        </Tile>
      </Group>

      <Group title="Using it sensibly" nav="Using it">
        {[
          { tone: 'ember', title: `Why ${SIZES[0].toLowerCase().replace('kelly', 'Kelly')} is rarely used`, text: ['The formula assumes you know the true growth and volatility. Nobody does, and Bitcoin has more extreme days than a bell curve allows.', 'Half Kelly keeps about three quarters of the extra growth with half the swings.'] },
          { tone: 'teal', title: 'Rules of thumb', text: ['Most people who use it stop at half or a quarter.', 'Keep any single volatile asset under half of your net worth, whatever the formula says.', 'If the answer is negative, the growth does not pay for the risk.'] },
          { tone: 'gold', title: 'Topping up and trimming', text: ['The formula assumes you hold the share steady. Rebalance monthly or quarterly, or once it drifts more than five points from your target.', 'Check your guesses every quarter.'] },
          { tone: 'plum', title: 'Further reading', text: ['Fortune’s Formula, by William Poundstone.', 'The Kelly Criterion in Blackjack, Sports Betting, and the Stock Market, by Ed Thorp (2006).', 'Fred Krueger’s threads on Kelly and Bitcoin, on X.'] },
        ].map((t) => (
          <Tile key={t.title} tone={t.tone as 'ember'}>
            <h3 className="font-(family-name:--font-display) text-lg leading-snug font-bold text-white">{t.title}</h3>
            <div className="mt-2.5 space-y-2 text-sm leading-relaxed text-white/85">{t.text.map((p) => <p key={p}>{p}</p>)}</div>
          </Tile>
        ))}
      </Group>
    </TabPage>
  )
}
