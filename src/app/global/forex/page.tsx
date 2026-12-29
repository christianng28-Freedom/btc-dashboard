'use client'
import { useMemo } from 'react'
import { keyFigure } from '@/components/look/KeyFigures'
import { dollars, indexed, latest, ridge, since, yearsAgo } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import { ChartTile, pct, PriceTile, stateOf, Tile } from '@/components/look/tiles'
import type { Point } from '@/components/look/TimeChart'
import { useSpan } from '@/components/look/useSpan'
import { useForexData } from '@/hooks/useForexData'
import { axisNumber } from '@/lib/format'
import type { ForexPair } from '@/lib/types'

const rate = (v: number) => v.toFixed(v >= 20 ? 2 : 4)
const NAMES: Record<string, [string, string]> = {
  EURUSD: ['Euro', 'in US dollars'],
  USDJPY: ['Japanese yen', 'yen per dollar'],
  GBPUSD: ['British pound', 'in US dollars'],
  AUDUSD: ['Australian dollar', 'in US dollars'],
}

/** The average of the last so many readings, at every date that has them. */
function average(data: Point[], days: number): Point[] {
  let sum = 0
  return data.flatMap((p, i) => {
    sum += p.value - (i >= days ? data[i - days].value : 0)
    return i < days - 1 ? [] : [{ date: p.date, value: sum / days }]
  })
}

const REGIMES = [
  { name: 'Fear', dollar: 'The dollar soars', color: '#ff8a5c', text: 'In a panic, investors sell risky assets and buy Treasuries, which takes dollars. The dollar rises whatever the state of the US economy.' },
  { name: 'Steady growth everywhere', dollar: 'The dollar drifts lower', color: '#a5d0ff', text: 'When other economies do well too, money leaves the US for higher returns in emerging markets and riskier assets.' },
  { name: 'The US pulls ahead', dollar: 'The dollar rises', color: '#3fd6c0', text: 'When the US grows faster than its peers, the Fed raises rates while others cut, and the higher yields attract money.' },
]

/** Stephen Jen's idea that the dollar does well at both extremes, drawn as the smile it is named after. */
function DollarSmile() {
  return (
    <Tile tone="ocean" className="sm:col-span-2 xl:col-span-4">
      <svg viewBox="0 0 900 190" className="w-full" role="img" aria-label="A smile-shaped curve: the dollar is strong in a panic, weak in steady global growth, and strong when the US pulls ahead.">
        <defs>
          <linearGradient id="smile" x1="0" x2="1">
            <stop offset="0" stopColor="#ff8a5c" />
            <stop offset="0.5" stopColor="#a5d0ff" />
            <stop offset="1" stopColor="#3fd6c0" />
          </linearGradient>
          <linearGradient id="smile-fade" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M30 22C160 190 330 158 450 158S740 190 870 22V190H30Z" fill="url(#smile-fade)" />
        <path d="M30 22C160 190 330 158 450 158S740 190 870 22" fill="none" stroke="url(#smile)" strokeWidth="6" strokeLinecap="round" />
        <circle cx="30" cy="22" r="9" fill="#ff8a5c" />
        <circle cx="450" cy="158" r="9" fill="#a5d0ff" />
        <circle cx="870" cy="22" r="9" fill="#3fd6c0" />
      </svg>
      <div className="mt-4 grid gap-5 sm:grid-cols-3">
        {REGIMES.map((r) => (
          <div key={r.name}>
            <h3 className="flex items-center gap-2 font-(family-name:--font-display) text-lg font-bold text-white">
              <span aria-hidden className="size-2.5 rounded-full" style={{ background: r.color }} />
              {r.name}
            </h3>
            <p className="mt-0.5 text-sm font-medium text-white">{r.dollar}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-white/80">{r.text}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-white/65">Idea: Stephen Jen, Morgan Stanley, 2001. A way of thinking, not a forecast.</p>
    </Tile>
  )
}

export default function ForexPage() {
  const query = useForexData()
  const { data } = query
  const { cut, over, control } = useSpan('forex', ['3M', '6M', '1Y', '2Y', '5Y'], '1Y')
  const state = stateOf(query)
  const dxy = data?.dxy
  const above = dxy?.ma200 != null && dxy.latest > dxy.ma200

  const ridges = useMemo(() => {
    if (!data) return null
    const { eurusd, usdjpy, gbpusd, audusd } = data.pairs
    const from = yearsAgo(1)
    return [
      ridge('US dollar index', data.dxy.history, (v) => v.toFixed(1), 30, from),
      ridge('Euro', eurusd.history, rate, 30, from),
      ridge('Yen per dollar', usdjpy.history, rate, 30, from),
      ridge('Pound', gbpusd.history, rate, 30, from),
      ridge('Australian dollar', audusd.history, rate, 30, from),
    ]
  }, [data])

  const lines = useMemo(() => {
    const history = data?.dxy.history ?? []
    const [dollar, btc] = [cut(history), cut(data?.btcHistory)]
    const from = [dollar[0]?.date ?? '', btc[0]?.date ?? ''].sort()[1]
    return { average: cut(average(history, 200)), dollar: indexed(since(dollar, from)), btc: indexed(since(btc, from)) }
  }, [data, cut])

  const month = data && ridges?.[0].change
  const pair = (p: ForexPair | undefined) => (
    <PriceTile
      name={p ? NAMES[p.pair]?.[0] ?? p.pair : 'Loading'}
      unit={p ? `${p.base}/${p.quote}, ${NAMES[p.pair]?.[1] ?? ''}` : ''}
      price={p ? rate(p.rate) : ''}
      moves={p ? [['Day', p.change1d], ['Month', p.change1m], ['Year', p.change1y]] : []}
      month={p?.change1m ?? 0}
      history={p?.history ?? []}
      shown={cut(p?.history)}
      format={rate}
      state={state}
    />
  )

  return (
    <TabPage
      tab="forex"
      title="Currencies"
      lead={
        dxy && month != null
          ? `The dollar index is ${dxy.latest.toFixed(1)}, ${Math.abs(month) < 0.3 ? 'little changed' : `${month > 0 ? 'up' : 'down'} ${Math.abs(month).toFixed(1)} points`} over the past month and ${above ? 'above' : 'below'} its 200-day average.`
          : 'The US dollar and the main currencies against it.'
      }
      ridges={ridges}
      years={1}
      caption="Teal is higher than a month ago, orange lower."
      span={control}
      figuresNote={`Change ${over}.`}
      figures={[
        keyFigure('Dollar index (DXY)', cut(dxy?.history), (v) => v.toFixed(1)),
        keyFigure('Euro', cut(data?.pairs.eurusd.history), rate),
        keyFigure('Yen per dollar', cut(data?.pairs.usdjpy.history), rate),
        keyFigure('Pound', cut(data?.pairs.gbpusd.history), rate),
        keyFigure('Australian dollar', cut(data?.pairs.audusd.history), rate),
        keyFigure('Bitcoin', cut(data?.btcHistory), dollars),
      ]}
    >
      <Group title="The US dollar">
        <ChartTile
          state={state}
          className="sm:col-span-2 xl:col-span-4"
          tone="navy"
          label="US dollar index (DXY)"
          value={dxy?.latest.toFixed(2)}
          detail={dxy && (above ? 'Above its 200-day average, a strong dollar' : 'Below its 200-day average, a weak dollar')}
          stats={dxy?.ma200 != null ? [{ label: '200-day average', value: dxy.ma200.toFixed(2) }] : []}
          lines={[
            { name: 'Dollar index', data: cut(dxy?.history), color: '#ffffff', bold: true },
            { name: '200-day average', data: lines.average, color: '#f0a93c' },
          ]}
          height={240}
          format={(v) => v.toFixed(1)}
          axis={axisNumber}
          source="ICE, through Yahoo Finance"
        />
      </Group>

      <Group title="The main pairs">
        {pair(data?.pairs.eurusd)}
        {pair(data?.pairs.usdjpy)}
        {pair(data?.pairs.gbpusd)}
        {pair(data?.pairs.audusd)}
      </Group>

      <Group title="The dollar and Bitcoin">
        <ChartTile
          state={state}
          className="sm:col-span-2 xl:col-span-4"
          tone="violet"
          label={`Bitcoin ${over}`}
          value={latest(lines.btc) && pct(latest(lines.btc)!.value - 100)}
          stats={latest(lines.dollar) ? [{ label: 'Dollar index', value: pct(latest(lines.dollar)!.value - 100) }] : []}
          lines={[
            { name: 'Bitcoin', data: lines.btc },
            { name: 'Dollar', data: lines.dollar },
          ]}
          height={230}
          format={(v) => v.toFixed(0)}
          axis={axisNumber}
          marks={[{ y: 100, label: 'Both start at 100' }]}
          note="They often move in opposite directions: a rising dollar tends to weigh on Bitcoin."
          source="Yahoo Finance"
        />
      </Group>

      <Group title="The dollar smile">
        <DollarSmile />
      </Group>
    </TabPage>
  )
}
