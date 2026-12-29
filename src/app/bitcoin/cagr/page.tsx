'use client'
import { useMemo, useState } from 'react'
import { mix } from '@/components/home/color'
import { buttonClass, fieldClass, Figure, Segmented } from '@/components/home/ui'
import { Chip, NumberField, saveFile } from '@/components/look/fields'
import { axisDollars, dollars, shortDollars } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import type { SceneRidge } from '@/components/look/TabScene'
import { Tile } from '@/components/look/tiles'
import { TimeChart } from '@/components/look/TimeChart'
import { useExtendedHistory } from '@/hooks/useExtendedHistory'
import { usePrice } from '@/hooks/usePrice'
import { growthAYear } from '@/lib/calc/returns'

const RATES = [10, 20, 30, 40, 50, 60]
const MILESTONES = [2030, 2035, 2040]
const PRICES = [50_000, 75_000, 87_500, 100_000, 150_000]
const TARGETS = [500_000, 1_000_000, 5_000_000, 10_000_000]
const MILLION = 1_000_000
const VIEWS = ['Price', 'My holding'] as const

const whole = (v: number) => dollars(Math.round(v))
const grown = (start: number, rate: number, years: number) => start * (1 + rate / 100) ** years

/**
 * Rows show year-end values, one full year of growth per row. From July on,
 * the first full year of growth ends nearer to the end of next year.
 */
function firstYear(): number {
  const now = new Date()
  return now.getFullYear() + (now.getMonth() >= 6 ? 1 : 0)
}

/** Slow growth is cool and fast growth warm, by the rate itself, so adding one never recolours the rest. */
function rateColor(rate: number): string {
  const t = Math.min(1, Math.max(0, (rate - 5) / 60))
  return t < 0.5 ? mix('#6aa2ff', '#4fd0b4', t * 2) : mix('#4fd0b4', '#ffc05a', t * 2 - 1)
}

export default function CagrPage() {
  const { price: livePrice } = usePrice()
  const { candles } = useExtendedHistory()
  // Today's price until the reader types one, rounded so nothing recalculates on every tick
  const [typed, setTyped] = useState<number | null>(null)
  const price = typed ?? Math.round(livePrice / 100) * 100
  const [held, setHeld] = useState(0)
  const [start, setStart] = useState(firstYear)
  const [end, setEnd] = useState(2040)
  const [chosen, setChosen] = useState<number[]>(RATES)
  const [added, setAdded] = useState<number[]>([])
  const [draft, setDraft] = useState('')
  const [view, setView] = useState<(typeof VIEWS)[number]>('Price')
  const [log, setLog] = useState(true)
  const [target, setTarget] = useState(MILLION)
  const [by, setBy] = useState(2030)
  const [copied, setCopied] = useState(false)

  const rates = useMemo(() => [...chosen, ...added].sort((a, b) => a - b), [chosen, added])
  const years = useMemo(() => Array.from({ length: end - start + 1 }, (_, i) => start + i), [start, end])
  const units = view === 'Price' ? 1 : held
  const worth = (rate: number, year: number) => grown(price, rate, year - start + 1) * units
  const empty = view === 'My holding' && !held

  // From the start of the first year, when no growth has been counted, to the end of the last
  const path = useMemo(
    () => (rate: number, by: number) =>
      Array.from({ length: (end - start + 1) * by + 1 }, (_, i): [string, number] => [new Date(Date.UTC(start, (i * 12) / by, 1)).toISOString().slice(0, 10), grown(price, rate, i / by)]),
    [start, end, price],
  )
  const ridges = useMemo((): SceneRidge[] | null => (price && rates.length ? rates.map((r) => ({ name: `at ${r}%`, value: shortDollars(grown(price, r, end - start + 1)), change: null, color: rateColor(r), series: path(r, 4) })) : null), [price, rates, end, start, path])
  const lines = useMemo(() => rates.map((r) => ({ name: `${r}%`, color: rateColor(r), data: path(r, 12).map(([date, v]) => ({ date, value: v * units })) })), [rates, path, units])

  const elapsed = by - start + 1
  const needed = elapsed > 0 && price * units > 0 ? ((target / (price * units)) ** (1 / elapsed) - 1) * 100 : null
  const millionBy = price && elapsed > 0 ? ((MILLION / price) ** (1 / Math.max(1, 2030 - start + 1)) - 1) * 100 : null

  const add = () => {
    const v = parseFloat(draft)
    if (v > 0 && v <= 500 && !rates.includes(v)) {
      if (RATES.includes(v)) setChosen((c) => [...c, v])
      else setAdded((a) => [...a, v])
    }
    setDraft('')
  }
  const reset = () => {
    setTyped(null)
    setHeld(0)
    setStart(firstYear())
    setEnd(2040)
    setChosen(RATES)
    setAdded([])
    setDraft('')
    setLog(true)
    setTarget(MILLION)
    setBy(2030)
  }
  const save = () => {
    const table = (title: string, times: number) => [title, ['Year', ...rates.map((r) => `${r}% a year`)].join(','), ...years.map((y) => [y, ...rates.map((r) => (grown(price, r, y - start + 1) * times).toFixed(2))].join(','))]
    saveFile('btc-cagr-analysis.csv', [`Starting price,${price}`, `Bitcoin held,${held}`, '', ...table('Bitcoin price', 1), '', ...table('Value of holding', held)].join('\n'))
  }
  const copy = async () => {
    await navigator.clipboard.writeText([['Year', ...rates.map((r) => `${r}%`)].join('\t'), ...years.map((y) => [y, ...rates.map((r) => whole(worth(r, y)))].join('\t'))].join('\n'))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <TabPage
      tab="cagr"
      title="CAGR"
      lead={
        millionBy != null && price
          ? `What steady yearly growth would do to today’s price. Reaching $1m by the end of 2030 would take ${millionBy.toFixed(0)}% a year from ${whole(price)}.`
          : 'What steady yearly growth would do to the Bitcoin price.'
      }
      ridges={ridges}
      years={end - start + 1}
      shared
      caption={`Each ridge is one growth rate, from today’s price to the end of ${end}.`}
      figuresNote="What Bitcoin has done, and what your growth rates would do."
      figures={[
        ...[4, 10].map((n) => {
          const grew = growthAYear(candles, n)
          return { label: `Past ${n} years`, value: grew == null ? undefined : `${grew.toFixed(0)}%`, detail: 'Actual growth a year' }
        }),
        { label: '$1m by 2030', value: millionBy == null ? undefined : `${millionBy.toFixed(0)}%`, detail: 'Growth a year it would take' },
        ...[...new Set([rates[0], rates[Math.floor(rates.length / 2)], rates[rates.length - 1]])].flatMap((r) => (r == null ? [] : [{ label: `At ${r}% a year`, value: price ? shortDollars(grown(price, r, end - start + 1)) : undefined, detail: `By the end of ${end}` }])),
      ]}
    >
      <Group title="Your assumptions" nav="Assumptions" grid="" aside={<button onClick={reset} className={buttonClass}>Reset</button>}>
        <Tile tone="navy">
          <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
            <NumberField label="Starting price" prefix="$" value={price} onChange={setTyped} step={500} min={1} hint={typed == null ? 'Today’s price, to the nearest $100' : undefined} />
            <NumberField label="Bitcoin you hold" value={held} onChange={setHeld} step={0.1} min={0} digits={2} hint={held ? `Worth ${whole(price * held)} at the starting price` : 'Enter it to see your own total'} />
            <NumberField label="First year" plain value={start} onChange={setStart} min={2000} max={end - 1} hint={`Growth is counted from the start of ${start}`} />
            <NumberField label="Last year" plain value={end} onChange={setEnd} min={start + 1} max={2100} />
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Starting price">
            <Chip on={typed == null} onClick={() => setTyped(null)}>Today’s price</Chip>
            {PRICES.map((p) => <Chip key={p} on={typed === p} onClick={() => setTyped(p)}>{shortDollars(p)}</Chip>)}
          </div>
          <div className="mt-5 border-t border-white/12 pt-4">
            <p className="text-sm text-white/80">Growth a year</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {RATES.map((r) => <Chip key={r} on={chosen.includes(r)} color={rateColor(r)} onClick={() => setChosen((c) => (c.includes(r) ? c.filter((x) => x !== r) : [...c, r]))}>{r}%</Chip>)}
              {added.map((r) => <Chip key={r} on color={rateColor(r)} onClick={() => setAdded((a) => a.filter((x) => x !== r))}>{r}% <span aria-label="remove">×</span></Chip>)}
              <form className="ml-1 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); add() }}>
                <input value={draft} onChange={(e) => setDraft(e.target.value)} inputMode="decimal" placeholder="Other %" aria-label="Another growth rate" className={`${fieldClass} w-24 placeholder:text-white/60`} />
                <button type="submit" className={buttonClass}>Add</button>
              </form>
            </div>
            <p className="mt-3 text-xs text-white/75">Bitcoin grew by roughly 60 to 80% a year from 2014 to 2024. The past does not say what comes next.</p>
          </div>
        </Tile>
      </Group>

      <Group title="Where that leads" nav="Growth" grid="" aside={<Segmented label="Show" options={VIEWS} value={view} onChange={setView} />}>
        <Tile tone="ocean">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Figure big heading label={`${view === 'Price' ? 'One bitcoin' : 'Your holding'} at the end of ${end}`} value={empty || !rates.length ? 'n/a' : `${shortDollars(worth(rates[0], end))} to ${shortDollars(worth(rates[rates.length - 1], end))}`} detail={rates.length ? `At ${rates[0]}% and ${rates[rates.length - 1]}% a year` : 'Choose a growth rate above'} />
            <Chip on={log} onClick={() => setLog((x) => !x)}>Log scale</Chip>
          </div>
          <div className="mt-4">
            {empty ? (
              <p className="flex h-[380px] items-center justify-center text-sm text-white/80">Enter how much bitcoin you hold to see what it could become.</p>
            ) : (
              <TimeChart lines={lines} label={`${view} at each growth rate`} format={whole} axis={axisDollars} height={380} log={log} marks={[{ y: MILLION, label: '$1m' }]} />
            )}
          </div>
        </Tile>
      </Group>

      <Group title="Milestones" grid="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
        {rates.map((r) => {
          const first = empty ? undefined : years.find((y) => worth(r, y) >= MILLION)
          const color = rateColor(r)
          return (
            <section key={r} className="scrub-card @container rounded-2xl p-4" style={{ background: `linear-gradient(165deg, ${mix(color, '#0c1424', 0.62)}, #111a32)` }}>
              <h3 className="flex items-center gap-2 text-sm text-white/85"><span aria-hidden className="size-2.5 rounded-full" style={{ background: color }} />{r}% a year</h3>
              <p className="mt-2.5 text-[13px] text-white/80">Passes $1m in</p>
              <p className={`flex h-9 items-center font-(family-name:--font-display) font-bold tracking-tight text-white ${first ? 'text-3xl [font-stretch:112%]' : 'text-xl'}`}>{first ?? `After ${end}`}</p>
              <dl className="mt-3 space-y-1 border-t border-white/12 pt-3 text-[13px]">
                {MILESTONES.filter((y) => y >= start && y <= end).map((y) => (
                  <div key={y} className="flex justify-between gap-2">
                    <dt className="text-white/75">{y}</dt>
                    <dd className="font-semibold text-white tabular-nums">{empty ? 'n/a' : shortDollars(worth(r, y))}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )
        })}
      </Group>

      <Group title="What would it take?" nav="What it takes" grid="">
        <Tile tone="gold">
          <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
            <div>
              <NumberField label={view === 'Price' ? 'For one bitcoin to reach' : 'For your holding to reach'} prefix="$" value={target} onChange={setTarget} step={100_000} min={1} />
              <div className="mt-3 flex flex-wrap gap-1.5">{TARGETS.map((t) => <Chip key={t} on={t === target} onClick={() => setTarget(t)}>{shortDollars(t)}</Chip>)}</div>
            </div>
            <NumberField label="By the end of" plain value={by} onChange={setBy} min={start} max={2100} />
            <Figure
              big heading label="It would have to grow"
              value={needed == null ? 'n/a' : needed <= 0 ? 'Already there' : `${needed.toFixed(1)}% a year`}
              detail={needed == null ? 'Enter how much bitcoin you hold first' : needed <= 0 ? undefined : needed > 80 ? '▲ Faster than its 2014 to 2024 pace' : needed >= 60 ? '◆ About its 2014 to 2024 pace' : '✓ Slower than its 2014 to 2024 pace'}
            />
          </div>
        </Tile>
      </Group>

      <Group title="Year by year" note={`${view === 'Price' ? 'The price of one bitcoin' : 'What your holding is worth'} at the end of each year.`} grid="" aside={<div className="flex gap-2"><button onClick={copy} className={buttonClass}>{copied ? 'Copied' : 'Copy table'}</button><button onClick={save} className={buttonClass}>Save as CSV</button></div>}>
        <Tile tone="steel">
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="w-full min-w-[40rem] text-sm tabular-nums">
              <thead>
                <tr>
                  <th className="pb-3 text-left text-[13px] font-normal text-white/75">Year</th>
                  {rates.map((r) => (
                    <th key={r} className="pb-3 pl-4 text-right text-[13px] font-semibold text-white"><span aria-hidden className="mr-1.5 inline-block size-2.5 rounded-full" style={{ background: rateColor(r) }} />{r}%</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {years.map((y) => (
                  <tr key={y} className="border-t border-white/10 hover:bg-white/5">
                    <td className="h-10 pr-4 font-semibold text-white">{y}</td>
                    {rates.map((r) => {
                      const v = worth(r, y)
                      const over = v >= MILLION
                      return (
                        <td key={r} title={`${whole(price)} × ${(1 + r / 100).toFixed(2)}^${y - start + 1}${view === 'Price' ? '' : ` × ${held} bitcoin`}`} className={`pl-4 text-right ${over ? 'font-semibold text-white' : 'text-white/80'}`} style={over ? { background: 'rgba(63,203,183,0.2)' } : undefined}>
                          <span className="pr-2">{empty ? 'n/a' : whole(v)}</span>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 flex items-center gap-2 text-xs text-white/75"><span aria-hidden className="size-3 rounded-[3px] bg-[#3fcbb7]/45" /> $1m or more. Point at a figure to see the sum behind it: the starting price, multiplied by one plus the rate, once for each year.</p>
        </Tile>
      </Group>

      <a href="https://casebitcoin.com/charts" target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-6 rounded-2xl bg-linear-160 from-[#5e4015] to-[#1c1a2e] p-5 transition-[filter] hover:brightness-115 focus-visible:outline-2 focus-visible:outline-white">
        <span>
          <span className="block font-semibold text-white">Bitcoin’s actual returns over every period</span>
          <span className="mt-0.5 block text-sm text-white/80">Rolling returns, falls and yearly growth, charted by Case Bitcoin</span>
        </span>
        <span aria-hidden className="text-xl text-white">↗</span>
      </a>
    </TabPage>
  )
}
