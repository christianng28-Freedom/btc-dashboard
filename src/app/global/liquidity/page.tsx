'use client'
import { useMemo } from 'react'
import { monthYear, shortDate } from '@/components/home/ui'
import { keyFigure } from '@/components/look/KeyFigures'
import { daysBefore, latest, ridge, yearsAgo } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import { ChartTile, pct, stateOf } from '@/components/look/tiles'
import type { Point } from '@/components/look/TimeChart'
import { useSpan } from '@/components/look/useSpan'
import { useLiquidityData } from '@/hooks/useLiquidityData'

/** Every series here is in billions of dollars. */
const usd = (v: number) => {
  const size = Math.abs(v)
  return `${v < 0 ? '−' : ''}$${size >= 1000 ? `${(size / 1000).toFixed(2)}tn` : `${size.toFixed(size < 10 ? 1 : 0)}bn`}`
}
const short = (v: number) => (Math.abs(v) >= 1000 ? `$${+(v / 1000).toFixed(1)}tn` : v ? `$${Math.round(v)}bn` : '$0')
const btc = (v: number) => `$${Math.round(v).toLocaleString('en-GB')}`
const btcShort = (v: number) => (v >= 1000 ? `$${v / 1000}k` : `$${v}`)
const change = (now?: Point, then?: Point) => (now && then?.value ? ((now.value - then.value) / Math.abs(then.value)) * 100 : null)

/** A weekly figure's latest move and its date. */
const weekly = (series?: Point[]) => {
  const [now, moved] = [latest(series), change(latest(series), daysBefore(series, 7))]
  return now && `${moved == null ? '' : `${pct(moved, 2)} on the week, `}${shortDate(now.date)}`
}

export default function LiquidityPage() {
  const query = useLiquidityData()
  const { data } = query
  const { cut, over, control } = useSpan('liquidity', ['6M', '1Y', '5Y', '10Y', '15Y'], '5Y')
  const state = stateOf(query)

  const parts = useMemo(() => {
    const history = data?.netLiquidity.history ?? []
    const pick = (key: 'net' | 'fedBalance' | 'tga' | 'rrp') => history.map((p) => ({ date: p.date, value: p[key] }))
    return { net: pick('net'), fed: pick('fedBalance'), tga: pick('tga'), rrp: pick('rrp') }
  }, [data])

  const ridges = useMemo(() => {
    if (!data) return null
    const from = yearsAgo(10)
    return [
      ridge('net liquidity', parts.net, usd, 365, from),
      ridge('Fed balance sheet', data.fedBalance.total, usd, 365, from),
      ridge('Treasury’s cash', data.tga, usd, 365, from),
      ridge('reverse repo', data.rrp, usd, 365, from),
      ridge('money supply', data.usM2.history, usd, 365, from),
      ridge('bank credit', data.creditGrowth.totalBankCredit, usd, 365, from),
    ]
  }, [data, parts])

  const fed = data?.fedBalance
  const credit = data?.creditGrowth
  const net = data?.netLiquidity.latest
  const year = change(latest(parts.net), daysBefore(parts.net, 365))
  const full = { state, className: 'sm:col-span-2 xl:col-span-4' }
  const wide = { state, className: 'sm:col-span-2' }

  return (
    <TabPage
      tab="liquidity"
      title="Liquidity"
      lead={
        net && year != null
          ? `Net liquidity in the US financial system is ${usd(net.net)}, ${Math.abs(year) < 0.5 ? 'little changed' : year > 0 ? `up ${year.toFixed(1)}%` : `down ${(-year).toFixed(1)}%`} on a year ago.`
          : 'How much money is moving through the US financial system.'
      }
      ridges={ridges}
      years={10}
      caption="Teal is higher than a year ago, orange lower."
      span={control}
      figuresNote={`Change ${over}.`}
      figures={[
        keyFigure('Net liquidity', cut(parts.net), usd),
        keyFigure('Fed balance sheet', cut(fed?.total), usd),
        keyFigure('Reverse repo', cut(data?.rrp), usd),
        keyFigure('Treasury’s cash', cut(data?.tga), usd),
        keyFigure('Money supply (M2)', cut(data?.usM2.history), usd),
        keyFigure('Bank credit', cut(credit?.totalBankCredit), usd),
      ]}
    >
      <Group title="Net liquidity and Bitcoin" nav="Net liquidity">
        <ChartTile
          {...full}
          tone="teal"
          label="US net liquidity"
          value={net && usd(net.net)}
          detail={net && `${pct(net.changeWoW, 2)} on the week, ${shortDate(net.date)}`}
          lines={[{ name: 'Net liquidity', data: cut(parts.net), kind: 'area' }]}
          height={210}
          gutter={58}
          span={latest(parts.net) && [cut(parts.net)[0].date, latest(parts.net)!.date]}
          format={usd}
          axis={short}
          events={[{ date: '2020-03-15', label: 'Fed starts buying bonds' }, { date: '2022-06-01', label: 'Fed starts shrinking' }]}
          second={{ label: 'Bitcoin, on a scale where equal steps are equal percentages', lines: [{ name: 'Bitcoin', data: cut(data?.btcHistory).filter((p) => p.date <= (latest(parts.net)?.date ?? '')), color: '#ffb14d' }], format: btc, axis: btcShort, height: 160, log: true }}
          source="FRED: WALCL, WTREGEN and RRPONTSYD. Bitcoin weekly from Yahoo Finance"
        />
        <ChartTile
          {...full}
          tone="navy"
          label="What makes it up"
          value={net && usd(net.fedBalance)}
          detail={net && `Fed balance sheet, before the two drains, all on ${shortDate(net.date)}`}
          stats={net && [{ label: 'Treasury’s cash', value: usd(net.tga) }, { label: 'Reverse repo', value: usd(net.rrp) }]}
          lines={[
            { name: 'Balance sheet', data: cut(parts.fed), bold: true },
            { name: 'Treasury’s cash', data: cut(parts.tga) },
            { name: 'Reverse repo', data: cut(parts.rrp) },
          ]}
          height={210}
          zero
          format={usd}
          axis={short}
          source="FRED: WALCL, WTREGEN and RRPONTSYD"
        />
      </Group>

      <Group title="Inside the Fed">
        <ChartTile
          {...full}
          tone="ocean"
          label="Fed balance sheet"
          value={fed && usd(latest(fed.total)!.value)}
          detail={weekly(fed?.total)}
          stats={fed && [{ label: 'Treasuries', value: usd(latest(fed.treasuries)!.value) }, { label: 'Mortgage bonds', value: usd(latest(fed.mbs)!.value) }]}
          lines={[
            { name: 'Total', data: cut(fed?.total), color: '#ffffff', bold: true },
            { name: 'Treasuries', data: cut(fed?.treasuries), color: '#6aabff' },
            { name: 'Mortgage bonds', data: cut(fed?.mbs), color: '#f0a93c' },
          ]}
          height={230}
          zero
          format={usd}
          axis={short}
          events={[{ date: '2020-03-15', label: 'Buying, from March 2020' }, { date: '2022-06-01', label: 'Shrinking, from June 2022' }]}
          source="FRED: WALCL, TREAST and WSHOMCB"
        />
        <ChartTile
          {...wide}
          tone="violet"
          label="Reverse repo"
          value={data && usd(latest(data.rrp)!.value)}
          detail={weekly(data?.rrp)}
          lines={[{ name: 'Reverse repo', data: cut(data?.rrp), kind: 'area' }]}
          zero
          format={usd}
          axis={short}
          note="Cash that money funds park at the Fed overnight. As it drains, it flows back into markets."
          source="FRED: RRPONTSYD"
          sourceHref="https://fred.stlouisfed.org/series/RRPONTSYD"
        />
        <ChartTile
          {...wide}
          tone="plum"
          label="Treasury’s cash at the Fed"
          value={data && usd(latest(data.tga)!.value)}
          detail={weekly(data?.tga)}
          lines={[{ name: 'Treasury’s cash', data: cut(data?.tga), kind: 'area' }]}
          zero
          format={usd}
          axis={short}
          note="The government's own account. Spending it down puts money into the system."
          source="FRED: WTREGEN"
          sourceHref="https://fred.stlouisfed.org/series/WTREGEN"
        />
      </Group>

      <Group title="Money supply">
        <ChartTile
          {...wide}
          tone="gold"
          label="US money supply (M2)"
          value={data && usd(latest(data.usM2.history)!.value)}
          detail={data && `${pct(change(latest(data.usM2.history), daysBefore(data.usM2.history, 28)) ?? 0, 2)} on the month, ${monthYear(latest(data.usM2.history)!.date)}`}
          lines={[{ name: 'M2', data: cut(data?.usM2.history), kind: 'area' }]}
          height={250}
          format={usd}
          axis={short}
          source="FRED: M2SL"
          sourceHref="https://fred.stlouisfed.org/series/M2SL"
        />
        <ChartTile
          {...wide}
          tone="ember"
          label="Money supply growth, on a year earlier"
          value={data && pct(latest(data.usM2.yoy)!.value)}
          detail={data && monthYear(latest(data.usM2.yoy)!.date)}
          lines={[{ name: 'Growth', data: cut(data?.usM2.yoy), kind: 'bars' }]}
          height={130}
          gutter={50}
          span={data && [cut(data.usM2.yoy)[0].date, latest(data.usM2.yoy)!.date]}
          format={(v) => pct(v)}
          axis={(v) => pct(v, 0)}
          second={{ label: 'Bitcoin over the same period', lines: [{ name: 'Bitcoin', data: cut(data?.btcHistory).filter((p) => p.date <= (latest(data?.usM2.yoy)?.date ?? '')), color: '#ffb14d' }], format: btc, axis: btcShort, height: 110, log: true }}
          source="FRED: M2SL. Bitcoin weekly from Yahoo Finance"
        />
      </Group>

      <Group title="Bank lending">
        <ChartTile
          {...wide}
          tone="steel"
          label="Total bank credit"
          value={credit && usd(latest(credit.totalBankCredit)!.value)}
          detail={weekly(credit?.totalBankCredit)}
          stats={credit && [{ label: 'Business loans', value: usd(latest(credit.businessLoans)!.value) }]}
          lines={[
            { name: 'Total credit', data: cut(credit?.totalBankCredit) },
            { name: 'Business loans', data: cut(credit?.businessLoans) },
          ]}
          height={200}
          zero
          format={usd}
          axis={short}
          source="FRED: TOTBKCR and BUSLOANS"
        />
        <ChartTile
          {...wide}
          tone="teal"
          label="Bank credit growth, on a year earlier"
          value={credit && pct(latest(credit.totalYoY)!.value)}
          detail="Slower growth means tighter conditions"
          stats={credit && [{ label: 'Business loans', value: pct(latest(credit.businessYoY)!.value) }]}
          lines={[
            { name: 'Total credit', data: cut(credit?.totalYoY) },
            { name: 'Business loans', data: cut(credit?.businessYoY) },
          ]}
          height={200}
          zero
          format={(v) => pct(v)}
          axis={(v) => pct(v, 0)}
          source="FRED: TOTBKCR and BUSLOANS"
        />
      </Group>
    </TabPage>
  )
}
