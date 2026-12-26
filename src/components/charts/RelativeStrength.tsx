'use client'
import { useMemo } from 'react'
import { Figure } from '@/components/home/ui'
import { daysBefore, latest } from '@/components/look/series'
import { PriceTile, stateOf, Tile, Waiting } from '@/components/look/tiles'
import type { Point } from '@/components/look/TimeChart'
import type { Cut } from '@/components/look/useSpan'
import { useDominance } from '@/hooks/useDominance'
import { type RatioPoint, useRelativeStrength } from '@/hooks/useRelativeStrength'

/** Whether a straight line through the series rises or falls. */
function slope(values: number[]): number {
  const middle = (values.length - 1) / 2
  const average = values.reduce((a, b) => a + b, 0) / values.length
  return values.reduce((sum, v, i) => sum + (i - middle) * (v - average), 0)
}

/** How closely two assets' daily moves have matched, from −1 to 1. */
function correlation(data: RatioPoint[], days: number): number | null {
  const rows = data.slice(-days - 1).filter((p) => p.btc > 0 && p.asset > 0)
  if (rows.length < 30) return null
  const moves = rows.slice(1).map((p, i) => [p.btc / rows[i].btc - 1, p.asset / rows[i].asset - 1])
  const mean = [0, 1].map((k) => moves.reduce((a, m) => a + m[k], 0) / moves.length)
  const sum = (f: (a: number, b: number) => number) => moves.reduce((a, m) => a + f(m[0] - mean[0], m[1] - mean[1]), 0)
  const spread = Math.sqrt(sum((a) => a * a) * sum((_, b) => b * b))
  return spread ? sum((a, b) => a * b) / spread : null
}

function RatioTile({ name, unit, rows, cut, digits, state, compare }: { name: string; unit: string; rows: RatioPoint[] | undefined; cut: Cut; digits: number; state: ReturnType<typeof stateOf>; compare?: string }) {
  const history = useMemo((): Point[] => (rows ?? []).map((r) => ({ date: r.date, value: r.ratio })), [rows])
  const shown = useMemo(() => cut(history), [cut, history])
  const now = latest(history)
  const over = (days: number) => {
    const then = daysBefore(history, days) ?? history[0]
    return now && then ? (now.value / then.value - 1) * 100 : 0
  }
  const format = (v: number) => v.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  const matched = compare && rows ? correlation(rows, 90) : null
  return (
    <PriceTile
      name={name}
      unit={unit}
      price={now ? format(now.value) : 'n/a'}
      moves={[['Month', over(30)], ['3 months', over(91)], ['Year', over(365)]]}
      month={over(30)}
      history={history}
      shown={shown}
      format={format}
      state={state === 'ready' && !now ? 'error' : state}
      extra={
        matched != null
          ? `${compare}: ${matched < 0 ? '−' : ''}${Math.abs(matched).toFixed(2)} over 90 days, where 1 is in step and −1 is opposite`
          : shown.length > 1 && (slope(shown.map((p) => p.value)) >= 0 ? 'Over the dates shown, Bitcoin has gained on it' : 'Over the dates shown, Bitcoin has lost ground to it')
      }
    />
  )
}

const PHASES = [
  { name: 'Altcoins lead', range: 'under 45%', from: 0, to: 45, color: '#e88a62' },
  { name: 'Mixed', range: '45 to 55%', from: 45, to: 55, color: '#c9d3e8' },
  { name: 'Bitcoin leads', range: 'over 55%', from: 55, to: 100, color: '#3fcbb7' },
]

function Dominance() {
  const query = useDominance()
  const { data } = query
  if (!data) return <Tile tone="steel"><Waiting state={stateOf(query)} height={230} /></Tile>
  const phase = PHASES.find((p) => data.dominance <= p.to)!
  return (
    <Tile tone="gold">
      <Figure big heading label="Bitcoin’s share of all crypto" value={`${data.dominance.toFixed(1)}%`} detail={phase.name} />
      <div className="relative mt-7 flex h-4 gap-0.5" aria-hidden>
        {PHASES.map((p) => (
          <span key={p.name} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${p.to - p.from}%`, background: p.color, opacity: p === phase ? 1 : 0.4 }} />
        ))}
        <span className="absolute -top-1.5 h-7 w-1 -translate-x-1/2 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.8)]" style={{ left: `${data.dominance}%` }} />
      </div>
      <ul className="mt-5 space-y-1.5 text-[13px] text-white/85">
        {PHASES.map((p) => (
          <li key={p.name} className={`flex items-center gap-2 ${p === phase ? 'font-semibold text-white' : ''}`}>
            <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: p.color }} />
            {p.name}, {p.range}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-white/75">Altcoins tend to lead late in a cycle. All crypto is worth ${(data.totalMarketCap / 1e12).toFixed(2)}tn.</p>
      <p className="mt-auto pt-3 text-xs text-white/65">Source: CoinGecko</p>
    </Tile>
  )
}

/** Bitcoin measured in other assets, rather than in dollars. */
export function RelativeStrength({ cut }: { cut: Cut }) {
  const query = useRelativeStrength()
  const state = stateOf(query)
  return (
    <>
      <Dominance />
      <RatioTile name="Against gold" unit="ounces of gold per bitcoin" rows={query.data?.gold} cut={cut} digits={1} state={state} />
      <RatioTile name="Against the S&P 500" unit="price divided by the index" rows={query.data?.spx} cut={cut} digits={2} state={state} />
      <RatioTile name="Against the US dollar" unit="price divided by the dollar index" rows={query.data?.dxy} cut={cut} digits={0} state={state} compare="Moves with the dollar" />
    </>
  )
}
