'use client'
import { useMemo, useState } from 'react'
import { buttonClass, Figure } from '@/components/home/ui'
import { axisDollars, dated, dollars, shortDollars } from '@/components/look/series'
import { pct, Tile } from '@/components/look/tiles'
import { TimeChart } from '@/components/look/TimeChart'
import { type BacktestPeriod, type BacktestResult, STRATEGIES, type StrategyId, type Trade, useBacktest } from '@/hooks/useBacktest'
import { useExtendedHistory } from '@/hooks/useExtendedHistory'

const date = (unix: number) => new Date(unix * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function Strategies({ active, onSelect }: { active: StrategyId; onSelect: (id: StrategyId) => void }) {
  return (
    <div role="group" aria-label="Trading rule" className="grid grid-cols-1 gap-2 sm:grid-cols-2 2xl:grid-cols-4">
      {STRATEGIES.map((s) => (
        <button
          key={s.id}
          aria-pressed={active === s.id}
          onClick={() => onSelect(s.id)}
          className={`rounded-xl px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-white ${active === s.id ? 'bg-white text-page' : 'bg-white/8 text-white hover:bg-white/14'}`}
        >
          <span className="block text-sm font-semibold">{s.name}</span>
          <span className={`block text-[13px] ${active === s.id ? 'text-page/75' : 'text-white/75'}`}>{s.description}</span>
        </button>
      ))}
    </div>
  )
}

function Trades({ trades }: { trades: Trade[] }) {
  if (!trades.length) return <p className="mt-3 text-sm text-white/80">No trade has closed in this period.</p>
  return (
    <div className="mt-3 max-h-80 overflow-auto">
      <table className="w-full min-w-[34rem] text-sm tabular-nums">
        <thead>
          <tr className="text-left text-xs text-white/75">
            <th className="py-2 pr-3 font-normal">Bought</th>
            <th className="py-2 pr-3 text-right font-normal">At</th>
            <th className="py-2 pr-3 pl-6 font-normal">Sold</th>
            <th className="py-2 pr-3 text-right font-normal">At</th>
            <th className="py-2 text-right font-normal">Result</th>
          </tr>
        </thead>
        <tbody>
          {[...trades].reverse().map((t) => (
            <tr key={t.entryTime} className="border-t border-white/12 text-white">
              <td className="py-2 pr-3">{date(t.entryTime)}</td>
              <td className="py-2 pr-3 text-right">{dollars(t.entryPrice)}</td>
              <td className="py-2 pr-3 pl-6">{date(t.exitTime)}</td>
              <td className="py-2 pr-3 text-right">{dollars(t.exitPrice)}</td>
              <td className={`py-2 text-right font-semibold ${t.pnl >= 0 ? 'text-up' : 'text-down'}`}>{pct(t.pnl)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Result({ r, log }: { r: BacktestResult; log: boolean }) {
  const [open, setOpen] = useState(false)
  const lines = useMemo(
    () => [
      { name: 'The rule', data: dated(r.equity, (e) => e.value), color: '#ffffff', bold: true },
      { name: 'Holding', data: dated(r.buyHoldEquity, (e) => e.value), color: '#f0a93c' },
    ],
    [r],
  )
  const ahead = r.cagr > r.buyHoldCagr
  return (
    <>
      <div className="mt-6 flex flex-wrap items-end gap-x-10 gap-y-4">
        <Figure big heading label="The rule" value={`${pct(r.cagr)} a year`} />
        <Figure big heading label="Buying and holding" value={`${pct(r.buyHoldCagr)} a year`} />
        <p className="pb-0.5 text-base font-semibold text-white">{ahead ? '✓ The rule did better' : '✕ Holding did better'}</p>
      </div>
      <div className="mt-5">
        <TimeChart lines={lines} label="Value of $10,000, following the rule and holding" format={shortDollars} axis={axisDollars} height={220} log={log} />
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 2xl:grid-cols-8">
        {(
          [
            ['Total return', pct(r.totalReturn)],
            ['$10,000 became', dollars(Math.round(r.finalEquity))],
            ['Largest fall', `−${r.maxDrawdown.toFixed(1)}%`],
            ['Trades', String(r.totalTrades)],
            ['Trades that won', `${r.winRate.toFixed(1)}%`],
            ['Average win', pct(r.avgWin)],
            ['Average loss', pct(-r.avgLoss)],
            ['Won per $1 lost', r.profitFactor === Infinity ? 'No losses' : `$${r.profitFactor.toFixed(2)}`],
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <dt className="text-[13px] text-white/80">{k}</dt>
            <dd className="mt-0.5 text-lg font-semibold text-white tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs leading-relaxed text-white/75">
        {date(r.windowStart)} to {date(r.windowEnd)}, on daily closes, fully in or fully out, with a {(r.feeRate * 100).toFixed(1)}% cost on each side.
        {r.carriedEntry && ' The rule was already holding when the period began.'}
        {r.isInPosition && ' It is holding now: that open trade counts in the return, but not in the trade figures.'}
      </p>
      <button onClick={() => setOpen((x) => !x)} aria-expanded={open} className={`${buttonClass} mt-4 self-start`}>
        {open ? 'Hide the trades' : `Show all ${r.trades.length} trades`}
      </button>
      {open && <Trades trades={r.trades} />}
    </>
  )
}

/** What following a moving-average rule would have made, against simply holding. */
export function BacktestPanel({ period }: { period: BacktestPeriod }) {
  const [strategy, setStrategy] = useState<StrategyId>('ema21x55')
  const { candles, isLoading } = useExtendedHistory()
  const result = useBacktest(candles, strategy, period)

  return (
    <Tile tone="violet">
      <Strategies active={strategy} onSelect={setStrategy} />
      {result ? <Result r={result} log={period === 'All' || period === '5Y'} /> : <p className="mt-6 text-sm text-white/80">{isLoading ? 'Loading the price history.' : 'The price history did not load, so this cannot be worked out.'}</p>}
    </Tile>
  )
}
