'use client'
import { useMemo } from 'react'
import { monthYear } from '@/components/home/ui'
import { keyFigure } from '@/components/look/KeyFigures'
import { indexed, latest, ridge, since, yearsAgo } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import { ChartTile, pct, PriceTile, stateOf } from '@/components/look/tiles'
import { useSpan } from '@/components/look/useSpan'
import { useCommoditiesData } from '@/hooks/useCommoditiesData'
import { axisNumber } from '@/lib/format'
import type { CommodityPrice } from '@/lib/types'

const usd = (v: number) => {
  const digits = v >= 1000 ? 0 : 2
  return `$${v.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}
const UNITS: Record<string, string> = { 'USD/troy oz': 'a troy ounce', 'USD/bbl': 'a barrel', 'USD/MMBtu': 'per million BTU', 'USD/lb': 'a pound', 'USD/MBF': 'per thousand board feet' }
const NAMES: Record<string, string> = { 'WTI Crude': 'US oil (WTI)', 'Brent Crude': 'Brent oil', 'Natural Gas': 'Natural gas' }
const nameOf = (c: CommodityPrice) => NAMES[c.name] ?? c.name
const moved = (v: number) => (Math.abs(v) < 0.5 ? 'little changed' : `${v > 0 ? 'up' : 'down'} ${Math.abs(v).toFixed(0)}%`)

export default function CommoditiesPage() {
  const query = useCommoditiesData()
  const { data } = query
  const { cut, over, control } = useSpan('commodities', ['3M', '6M', '1Y', '2Y', '5Y'], '1Y')
  const state = stateOf(query)
  const { metals, energy, industrial, ppiCommodities: ppi } = data ?? {}

  const ridges = useMemo(() => {
    if (!data) return null
    const { metals: m, energy: e, industrial: i } = data
    return [m.gold, e.wti, m.silver, i.copper, m.platinum, e.brent, e.naturalGas].map((c) => ridge(nameOf(c), c.history, usd, 30, yearsAgo(1)))
  }, [data])

  const versus = useMemo(() => {
    const [gold, btc] = [cut(data?.metals.gold.history), cut(data?.btcHistory)]
    const from = [gold[0]?.date ?? '', btc[0]?.date ?? ''].sort()[1]
    return { gold: indexed(since(gold, from)), btc: indexed(since(btc, from)) }
  }, [data, cut])

  const tile = (c: CommodityPrice | undefined, className?: string) => (
    <PriceTile
      name={c ? nameOf(c) : 'Loading'}
      unit={c ? UNITS[c.unit] ?? c.unit : ''}
      price={c ? usd(c.price) : ''}
      moves={c ? [['Day', c.change1d], ['Month', c.change1m], ['Year', c.change1y]] : []}
      month={c?.change1m ?? 0}
      history={c?.history ?? []}
      shown={cut(c?.history)}
      format={usd}
      state={state}
      className={className}
    />
  )
  const r = data?.correlation90d
  const wide = { state, className: 'sm:col-span-2' }

  return (
    <TabPage
      tab="commodities"
      title="Commodities"
      lead={
        metals && energy && industrial
          ? `Over the past month gold is ${moved(metals.gold.change1m)}, US oil is ${moved(energy.wti.change1m)} and copper is ${moved(industrial.copper.change1m)}. Prices are futures, in US dollars.`
          : 'Metals, energy and materials, from the futures markets.'
      }
      ridges={ridges}
      years={1}
      caption="Teal is higher than a month ago, orange lower."
      span={control}
      figuresNote={`Change ${over}.`}
      figures={[
        keyFigure('Gold', cut(metals?.gold.history), usd),
        keyFigure('Silver', cut(metals?.silver.history), usd),
        keyFigure('US oil (WTI)', cut(energy?.wti.history), usd),
        keyFigure('Natural gas', cut(energy?.naturalGas.history), usd),
        keyFigure('Copper', cut(industrial?.copper.history), usd),
        keyFigure('All producer prices', cut(ppi?.index), (v) => v.toFixed(1)),
      ]}
    >
      <Group title="Precious metals">
        {tile(metals?.gold)}
        {tile(metals?.silver)}
        {tile(metals?.platinum)}
        <ChartTile
          state={state}
          tone="gold"
          label="Gold and silver ratio"
          value={latest(metals?.goldSilverRatio)?.value.toFixed(1)}
          detail="ounces of silver per ounce of gold"
          lines={[{ name: 'Ratio', data: cut(metals?.goldSilverRatio), kind: 'area' }]}
          height={118}
          format={(v) => v.toFixed(1)}
          axis={axisNumber}
          note="A high ratio has historically favoured silver."
        />
      </Group>

      <Group title="Energy and materials" nav="Energy" grid="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        {tile(energy?.wti)}
        {tile(energy?.brent)}
        {tile(energy?.naturalGas)}
        {tile(industrial?.copper)}
        {tile(industrial?.lumber)}
      </Group>

      <Group title="Gold and Bitcoin">
        <ChartTile
          state={state}
          className="sm:col-span-2 xl:col-span-4"
          tone="ember"
          label="How closely they move together"
          value={r == null ? 'n/a' : r.toFixed(2)}
          detail={r == null ? undefined : `90-day correlation: ${r > 0.5 ? 'strong' : r > 0.2 ? 'moderate' : r < 0 ? 'negative' : 'weak'}, where 1 is in step and 0 is unrelated`}
          stats={
            data && [
              { label: 'Gold', value: usd(data.metals.gold.price) },
              { label: 'Bitcoin', value: usd(latest(data.btcHistory)?.value ?? 0) },
            ]
          }
          lines={[
            { name: 'Gold', data: versus.gold },
            { name: 'Bitcoin', data: versus.btc },
          ]}
          height={250}
          format={(v) => v.toFixed(0)}
          axis={axisNumber}
          marks={[{ y: 100, label: 'Both start at 100' }]}
          note="Both prices set to 100 at the start, so the lines show percentage gains and losses."
          source="Yahoo Finance: gold futures and Bitcoin"
        />
      </Group>

      <Group title="Commodity prices overall" nav="Overall prices">
        <ChartTile
          {...wide}
          tone="navy"
          label="US producer prices, all commodities"
          value={ppi?.latest.value.toFixed(1)}
          detail={ppi && `Index, ${monthYear(ppi.latest.date)}`}
          lines={[{ name: 'Index', data: cut(ppi?.index), kind: 'area' }]}
          height={190}
          format={(v) => v.toFixed(1)}
          axis={axisNumber}
          source="FRED: PPIACO, not seasonally adjusted"
          sourceHref="https://fred.stlouisfed.org/series/PPIACO"
        />
        <ChartTile
          {...wide}
          tone="plum"
          label="Change on a year earlier"
          value={ppi && pct(ppi.latest.yoy)}
          detail={ppi && monthYear(ppi.latest.date)}
          lines={[{ name: 'Change', data: cut(ppi?.yoy), kind: 'bars' }]}
          height={190}
          format={(v) => pct(v)}
          axis={pct}
          source="FRED: PPIACO"
          sourceHref="https://fred.stlouisfed.org/series/PPIACO"
        />
      </Group>
    </TabPage>
  )
}
