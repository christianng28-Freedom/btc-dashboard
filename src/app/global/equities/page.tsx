'use client'
import { useMemo, useState } from 'react'
import { EquityWatchlist } from '@/components/equities/EquityWatchlist'
import { mix } from '@/components/home/color'
import { keyFigure } from '@/components/look/KeyFigures'
import { ridge, yearsAgo } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import { ChartTile, pct, PriceTile, stateOf, Tile, Waiting } from '@/components/look/tiles'
import { useSpan } from '@/components/look/useSpan'
import { useEquitiesData } from '@/hooks/useEquitiesData'
import { axisNumber } from '@/lib/format'
import type { GlobalEquityIndex } from '@/lib/types'

const level = (v: number) => v.toLocaleString('en-GB', { minimumFractionDigits: v < 1000 ? 2 : 0, maximumFractionDigits: v < 1000 ? 2 : 0 })
const VIX = { complacent: 'Very calm', normal: 'Normal', elevated: 'Nervous', fear: 'Fear' } as const
const NAMES: Record<string, string> = { MSTR: 'Strategy', MARA: 'MARA', RIOT: 'Riot Platforms', COIN: 'Coinbase', '^IXIC': 'Nasdaq', '000001.SS': 'Shanghai' }
const nameOf = (i: GlobalEquityIndex) => NAMES[i.symbol] ?? i.name

const COLUMNS = [
  ['change1d', 'Day', 3],
  ['change1w', 'Week', 6],
  ['change1m', 'Month', 10],
  ['change3m', '3 months', 15],
  ['changeYtd', 'This year', 25],
  ['change1y', 'Year', 25],
] as const
type Column = (typeof COLUMNS)[number][0]

/** Every index against every period. Each column shades to its own usual range. */
function Performance({ rows }: { rows: Array<GlobalEquityIndex & { region: string }> }) {
  const [sort, setSort] = useState<{ by: Column; down: boolean }>({ by: 'change1m', down: true })
  const sorted = [...rows].sort((a, b) => (a[sort.by] - b[sort.by]) * (sort.down ? -1 : 1))
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-[640px] border-separate border-spacing-[3px] text-sm">
        <thead>
          <tr className="text-white/80">
            <th scope="col" className="py-1 text-left font-normal">Index</th>
            {COLUMNS.map(([key, label]) => (
              <th key={key} scope="col" aria-sort={sort.by === key ? (sort.down ? 'descending' : 'ascending') : undefined} className="p-0 font-normal">
                <button
                  onClick={() => setSort({ by: key, down: sort.by === key ? !sort.down : true })}
                  className={`w-full rounded-md px-2 py-1 text-right hover:text-white focus-visible:outline-2 focus-visible:outline-white ${sort.by === key ? 'font-semibold text-white' : ''}`}
                >
                  {label}{sort.by === key ? (sort.down ? ' ↓' : ' ↑') : ''}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.symbol}>
              <th scope="row" className="py-1.5 pr-3 text-left font-normal whitespace-nowrap">
                <span className="font-semibold text-white">{nameOf(r)}</span> <span className="text-xs text-white/65">{r.region}</span>
                <span className="block text-xs text-white/75 tabular-nums">{level(r.price)}</span>
              </th>
              {COLUMNS.map(([key, , full]) => {
                const v = r[key]
                return (
                  <td
                    key={key}
                    className="rounded-md px-2 text-right font-medium text-white tabular-nums"
                    style={{ background: mix('#2a3958', v >= 0 ? '#00857a' : '#b5481f', Math.min(1, Math.abs(v) / full) ** 0.7) }}
                  >
                    {pct(v)}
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

export default function EquitiesPage() {
  const query = useEquitiesData()
  const { data } = query
  const { cut, over, control } = useSpan('equities', ['3M', '6M', '1Y', '2Y', '5Y'], '1Y')
  const state = stateOf(query)
  const { usIndices: us, european: eu, asiaPacific: asia, cryptoAdjacent: crypto, vix } = data ?? {}

  const ridges = useMemo(() => {
    if (!data) return null
    const { usIndices: u, european: e, asiaPacific: a } = data
    return [u.sp500, u.nasdaq, u.russell2000, e.dax, a.nikkei, a.hangSeng, e.ftse100].map((i) => ridge(nameOf(i), i.history, level, 30, yearsAgo(1)))
  }, [data])

  const rows = useMemo(() => {
    if (!data) return []
    const from = (group: Record<string, GlobalEquityIndex>, region: string) => Object.values(group).filter((i) => i.price > 0).map((i) => ({ ...i, region }))
    return [...from(data.usIndices, 'US'), ...from(data.european, 'Europe'), ...from(data.asiaPacific, 'Asia-Pacific')]
  }, [data])

  const tile = (i: GlobalEquityIndex | undefined, money = '', link?: number | null) => (
    <PriceTile
      name={i ? nameOf(i) : 'Loading'}
      unit={i?.symbol.replace('^', '') ?? ''}
      price={i ? money + level(i.price) : ''}
      moves={i ? (money ? [['Day', i.change1d], ['Month', i.change1m], ['This year', i.changeYtd], ['Year', i.change1y]] : [['Day', i.change1d], ['Week', i.change1w], ['Month', i.change1m], ['This year', i.changeYtd]]) : []}
      month={i?.change1m ?? 0}
      history={i?.history ?? []}
      shown={cut(i?.history)}
      format={(v) => money + level(v)}
      extra={link == null ? undefined : `Moves with Bitcoin: ${link.toFixed(2)} (90-day correlation)`}
      state={state === 'ready' && !i?.price ? 'error' : state}
    />
  )

  return (
    <TabPage
      tab="equities"
      title="Stock markets"
      lead={
        us && vix
          ? `The S&P 500 is at ${level(us.sp500.price)}, ${us.sp500.change1w >= 0 ? 'up' : 'down'} ${Math.abs(us.sp500.change1w).toFixed(1)}% on the week and ${us.sp500.changeYtd >= 0 ? 'up' : 'down'} ${Math.abs(us.sp500.changeYtd).toFixed(1)}% this year. The VIX is ${vix.latest.toFixed(1)}: ${VIX[vix.zone].toLowerCase()}.`
          : 'The main indices, market fear, and the companies you follow.'
      }
      ridges={ridges}
      years={1}
      caption="Teal is higher than a month ago, orange lower."
      span={control}
      figuresNote={`Change ${over}.`}
      figures={[
        keyFigure('S&P 500', cut(us?.sp500.history), level),
        keyFigure('Nasdaq', cut(us?.nasdaq.history), level),
        keyFigure('Market fear (VIX)', cut(vix?.history), (v) => v.toFixed(1), 'points'),
        keyFigure('Euro Stoxx 50', cut(eu?.stoxx50.history), level),
        keyFigure('Nikkei 225', cut(asia?.nikkei.history), level),
        keyFigure('Hang Seng', cut(asia?.hangSeng.history), level),
      ]}
    >
      <Group title="Your watchlist" nav="Watchlist">
        <div className="sm:col-span-2 xl:col-span-4"><EquityWatchlist /></div>
      </Group>

      <Group title="United States">
        {tile(us?.sp500)}
        {tile(us?.nasdaq)}
        {tile(us?.russell2000)}
        {tile(us?.dowJones)}
        <ChartTile
          state={state}
          className="sm:col-span-2 xl:col-span-4"
          tone="plum"
          label="Market fear (VIX)"
          value={vix?.latest.toFixed(1)}
          detail={vix && `${VIX[vix.zone]}. ${pct(vix.change1d)} on the day`}
          lines={[{ name: 'VIX', data: cut(vix?.history) }]}
          height={230}
          format={(v) => v.toFixed(1)}
          axis={axisNumber}
          zones={[
            { from: 0, to: 15, label: 'Very calm, below 15', color: '#3fcbb7' },
            { from: 15, to: 25, label: 'Normal', color: '#6aabff' },
            { from: 25, to: 35, label: 'Nervous, above 25', color: '#ffc27a' },
            { from: 35, to: 999, label: 'Fear, above 35', color: '#ff8a5c' },
          ]}
          source="Cboe, through Yahoo Finance"
        />
      </Group>

      <Group title="Europe" grid="grid gap-3 sm:gap-4 sm:grid-cols-3">
        {tile(eu?.stoxx50)}
        {tile(eu?.dax)}
        {tile(eu?.ftse100)}
      </Group>

      <Group title="Asia-Pacific">
        {tile(asia?.nikkei)}
        {tile(asia?.hangSeng)}
        {tile(asia?.shanghai)}
        {tile(asia?.asx200)}
      </Group>

      <Group title="Stocks tied to Bitcoin" nav="Bitcoin stocks">
        {tile(crypto?.mstr, '$', data?.correlations.mstr)}
        {tile(crypto?.mara, '$', data?.correlations.mara)}
        {tile(crypto?.riot, '$', data?.correlations.riot)}
        {tile(crypto?.coin, '$', data?.correlations.coin)}
      </Group>

      <Group title="Every index compared" nav="Compared" grid="grid">
        <Tile tone="steel">{state === 'ready' ? <Performance rows={rows} /> : <Waiting state={state} height={480} />}</Tile>
      </Group>
    </TabPage>
  )
}
