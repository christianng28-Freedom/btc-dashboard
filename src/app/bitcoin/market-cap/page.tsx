'use client'
import { useMemo } from 'react'
import { Figure } from '@/components/home/ui'
import { keyFigure } from '@/components/look/KeyFigures'
import { axisDollars, candleDate, dated, dollars, shortDollars, since } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import { ChartTile, pct, type State, Tile } from '@/components/look/tiles'
import type { Point, Ribbon } from '@/components/look/TimeChart'
import { useSpan } from '@/components/look/useSpan'
import { type Asset, AssetMap } from '@/components/market-cap/AssetMap'
import { BlockScene } from '@/components/market-cap/BlockScene'
import { WhatIf } from '@/components/market-cap/WhatIf'
import { useExtendedHistory } from '@/hooks/useExtendedHistory'
import { useMarketCapData } from '@/hooks/useMarketCapData'
import { fitGrowth } from '@/lib/calc/growth-trend'
import { ASSET_CLASS_VALUES, COMPANY_COMPARISONS } from '@/lib/constants'

/** Plain names and tile colours for the asset classes. */
const LOOKS: Record<string, [name: string, color: string]> = {
  'Global Derivatives': ['Derivatives', '#4b5877'],
  'Global Real Estate': ['Real estate', '#6d55a8'],
  'Global Debt (Bonds)': ['Bonds', '#3f66ad'],
  'Global Equities': ['Shares', '#1f8a80'],
  'Global M2 Money Supply': ['Money (M2)', '#93508a'],
  'All Commodities': ['Commodities', '#a8553a'],
  Gold: ['Gold', '#a87b22'],
  'Art & Collectibles': ['Art', '#7a3f5f'],
  Silver: ['Silver', '#6f7f9c'],
}
const ASSETS: Asset[] = ASSET_CLASS_VALUES.map((a) => ({ name: LOOKS[a.name][0], color: LOOKS[a.name][1], value: a.value, source: a.source })).sort((a, b) => b.value - a.value)
/** Derivatives are contracts on the other assets, so they are listed but never added up. */
const REAL = ASSETS.filter((a) => a.name !== 'Derivatives')

const share = (part: number, whole: number) => {
  const p = (part / whole) * 100
  return p < 0.01 ? 'under 0.01%' : `${p.toFixed(p < 1 ? 2 : p < 10 ? 1 : 0)}%`
}

export default function MarketCapPage() {
  const { start, cut, over, control } = useSpan('market-cap', ['1Y', '2Y', '4Y', 'All'], 'All')
  const m = useMarketCapData().data
  const { candles, isError } = useExtendedHistory()
  const chart: State = candles.length ? 'ready' : isError ? 'error' : 'loading'

  const all = useMemo((): Asset[] => (m ? [...REAL, { name: 'Bitcoin', value: m.marketCap, color: '#ffb14d', source: 'CoinGecko, live' }] : REAL), [m])
  const blocks = useMemo(() => all.map((a) => ({ name: a.name, value: a.value, label: shortDollars(a.value), hero: a.name === 'Bitcoin' })), [all])
  const rows = m ? [...ASSETS, all[all.length - 1]].sort((a, b) => b.value - a.value) : ASSETS
  const total = all.reduce((s, a) => s + a.value, 0)

  const trend = useMemo(() => {
    if (candles.length < 100) return null
    const { points, line, sigma } = fitGrowth(candles)
    const at = (unix: number, value: number): Point => ({ date: candleDate(unix), value })
    const band = (name: string, k: number, color: string, opacity: number): Ribbon => ({ name, color, opacity, data: line.map((p) => ({ date: candleDate(p.time), lo: p.value * 10 ** (-k * sigma), hi: p.value * 10 ** (k * sigma) })) })
    const last = points[points.length - 1]
    return {
      actual: points.map((p) => at(p.time, p.value)),
      line: line.map((p) => at(p.time, p.value)),
      ribbons: [band('Wide range: 19 days in 20', 2, '#7f8fd6', 0.2), band('Usual range: two days in three', 1, '#7f8fd6', 0.3)],
      gap: (last.value / last.trend - 1) * 100,
      now: last,
    }
  }, [candles])

  const companies = [
    ...COMPANY_COMPARISONS.map((c) => ({ name: c.name, value: c.mcap, color: '#5f7fc0' })),
    ...(m ? [{ name: 'Bitcoin', value: m.marketCap, color: '#ffb14d' }, { name: 'Ether', value: m.ethMarketCap, color: '#a593ff' }] : []),
  ].sort((a, b) => b.value - a.value)
  const place = companies.findIndex((c) => c.name === 'Bitcoin') + 1
  const gold = REAL.find((a) => a.name === 'Gold')!

  return (
    <TabPage
      tab="market-cap"
      title="Market cap"
      lead={m ? `All bitcoin is worth ${shortDollars(m.marketCap)}. That is ${share(m.marketCap, gold.value)} of all gold and ${share(m.marketCap, total)} of the assets below.` : 'How big Bitcoin is next to everything else people own.'}
      scene={<BlockScene blocks={blocks} />}
      caption="The volume of each block is its value."
      span={control}
      figuresNote={`Change ${over}.`}
      figures={[
        { ...keyFigure('Market value', cut(trend?.actual), shortDollars), value: m && shortDollars(m.marketCap) },
        { ...keyFigure('Price', cut(dated(candles, (c) => c.close)), dollars), value: m && dollars(Math.round(m.price)), detail: m && `${pct(m.change24h)} in 24 hours` },
        { label: 'Highest price ever', value: m && dollars(Math.round(m.ath)), detail: m && `Today’s price is ${((1 - m.price / m.ath) * 100).toFixed(0)}% below it` },
        { label: 'Bitcoin in existence', value: m && `${(m.circulatingSupply / 1e6).toFixed(2)}m`, detail: m && `${((m.circulatingSupply / 21e6) * 100).toFixed(1)}% of the 21m there will ever be` },
        { label: 'Next to all gold', value: m && share(m.marketCap, gold.value), detail: `Gold is worth ${shortDollars(gold.value)}` },
        { label: 'Next to Ether', value: m && `${(m.marketCap / m.ethMarketCap).toFixed(1)} times`, detail: m && `Ether is worth ${shortDollars(m.ethMarketCap)}` },
      ]}
    >
      <Group title="Next to everything else" nav="By asset">
        <Tile tone="steel" className="sm:col-span-2">
          <Figure big heading label="All of these together" value={shortDollars(total)} detail="Each block is drawn to scale" />
          <div className="mt-4"><AssetMap assets={all} height={410} /></div>
          <p className="mt-3 text-xs leading-relaxed text-white/75">Derivatives are left out: they are contracts on the other assets, not things owned.</p>
        </Tile>
        <Tile tone="violet" className="sm:col-span-2">
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[13px] text-white/75">
                  <th className="pb-2.5 font-normal">Asset</th>
                  <th className="pb-2.5 text-right font-normal">Worth</th>
                  <th className="pb-2.5 pl-6 font-normal">Bitcoin is</th>
                  <th className="hidden pb-2.5 text-right font-normal @min-[32rem]:table-cell">Source</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const hero = a.name === 'Bitcoin'
                  return (
                    <tr key={a.name} className={`border-t border-white/12 ${hero ? 'font-semibold text-[#ffd07a]' : 'text-white'}`}>
                      <td className="h-10.5 whitespace-nowrap">
                        <span aria-hidden className="mr-2.5 inline-block size-2.5 rounded-[3px]" style={{ background: a.color }} />
                        {a.name}
                      </td>
                      <td className="text-right font-semibold tabular-nums">{shortDollars(a.value)}</td>
                      <td className="w-[34%] pl-6">
                        {m && !hero && (
                          <span className="flex items-center gap-2.5">
                            <span className="h-2 min-w-10 flex-1 overflow-hidden rounded-full bg-black/25" aria-hidden><span className="block h-full rounded-full bg-[#ffb14d]" style={{ width: `${Math.min(100, (m.marketCap / a.value) * 100)}%` }} /></span>
                            <span className="w-12 text-right tabular-nums">{share(m.marketCap, a.value).replace('under ', '<')}</span>
                          </span>
                        )}
                      </td>
                      <td className="hidden text-right text-xs text-white/70 @min-[32rem]:table-cell">{a.source}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-auto pt-3 text-xs leading-relaxed text-white/75">Estimates from early 2026, apart from Bitcoin. With derivatives counted, everything comes to {shortDollars(total + ASSETS[0].value)}.</p>
        </Tile>
      </Group>

      <Group title="What if it grew into one of them?" nav="What if?" grid="">
        <WhatIf assets={ASSETS} price={m?.price ?? 0} supply={m?.circulatingSupply ?? 0} />
      </Group>

      <Group title="On its long-run path" nav="Long-run path" grid="">
        <ChartTile
          tone="navy"
          state={chart}
          label="Market value against its trend"
          value={trend ? `${Math.abs(trend.gap).toFixed(0)}% ${trend.gap < 0 ? 'below' : 'above'}` : undefined}
          detail="A growth curve fitted to every day since 2014"
          stats={trend ? [{ label: 'Bitcoin now', value: shortDollars(trend.now.value) }, { label: 'On the trend', value: shortDollars(trend.now.trend) }] : []}
          lines={trend ? [{ name: 'Bitcoin', data: cut(trend.actual), color: '#ffb14d', bold: true }, { name: 'Trend', data: since(trend.line, start), color: '#d5dff2', dashed: true }] : []}
          ribbons={trend?.ribbons.map((b) => ({ ...b, data: b.data.filter((d) => d.date >= start) }))}
          log
          fit
          height={420}
          format={shortDollars}
          axis={axisDollars}
          marks={[{ y: 2e12, label: '$2tn' }, { y: 5e12, label: '$5tn' }, { y: 2e13, label: '$20tn' }]}
          note="The curve is a power law, run on to the start of 2028. The bands show how far the price has usually strayed from it. A fit to the past, not a forecast."
          source="Yahoo Finance prices, supply worked out from the halving schedule"
        />
      </Group>

      <Group title="If it were a company" nav="Companies" grid="">
        <Tile tone="ocean">
          <Figure big heading label="Bitcoin would rank" value={place ? `${place} of ${companies.length}` : '…'} detail="Among eight of the largest companies, and Ether" />
          <ul className="mt-5 space-y-2.5">
            {companies.map((c) => (
              <li key={c.name} className="grid grid-cols-[7.5rem_1fr] items-center gap-4 text-sm sm:grid-cols-[10rem_1fr]">
                <span className={c.name === 'Bitcoin' ? 'font-semibold text-white' : 'text-white/85'}>{c.name}</span>
                <span className="flex items-center gap-3">
                  <span className="h-5 rounded-r-md" style={{ width: `${(c.value / companies[0].value) * 82}%`, background: `linear-gradient(to right, color-mix(in srgb, ${c.color} 45%, transparent), ${c.color})` }} aria-hidden />
                  <span className="font-semibold text-white tabular-nums">{shortDollars(c.value)}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs text-white/75">Company values are from 23 March 2026. Bitcoin and Ether are live.</p>
        </Tile>
      </Group>
    </TabPage>
  )
}
