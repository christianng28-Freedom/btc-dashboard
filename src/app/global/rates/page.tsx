'use client'
import { useMemo } from 'react'
import { Figure, shortDate } from '@/components/home/ui'
import { CurveChart } from '@/components/look/CurveChart'
import { keyFigure } from '@/components/look/KeyFigures'
import { moveOver, ridge, yearsAgo } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import { ChartTile, stateOf, Tile, Waiting } from '@/components/look/tiles'
import { useSpan } from '@/components/look/useSpan'
import { useRatesData } from '@/hooks/useRatesData'
import { signed } from '@/lib/format'
import { CALENDAR } from '@/lib/markets/calendar'

const two = (v: number) => `${v.toFixed(2)}%`
const points = (v: number | null | undefined, over: string) => (v == null ? undefined : `${signed(v, 2, ' points')} ${over}`)
const spread = (v: number) => signed(v, 2, ' pts')
const inverted = (v: number) => (v < 0 ? 'Inverted' : 'Not inverted')
const long = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export default function RatesPage() {
  const query = useRatesData()
  const { data } = query
  const { cut, over, control } = useSpan('rates', ['6M', '1Y', '2Y', '5Y', '10Y'], '10Y')
  const state = stateOf(query)
  const key = data?.keyRates
  const snap = data?.snapshot
  const real = data?.realRates.latest
  const credit = data?.credit.latest
  const move = data?.move.latest
  const five = snap?.points.find((p) => p.maturity === '5Y')?.current
  const lower = key?.fedFundsLower[key.fedFundsLower.length - 1]?.value

  const gap = data?.spreads.latest.spread10y2y.value ?? 0

  const today = new Date().toISOString().slice(0, 10)
  const meeting = CALENDAR.find((e) => e.category === 'fomc' && e.date >= today)
  const days = meeting && Math.round((Date.parse(meeting.date) - Date.parse(today)) / 86_400_000)

  const wide = { state, className: 'sm:col-span-2' }
  const full = { state, className: 'sm:col-span-2 xl:col-span-4' }

  const ridges = useMemo(() => {
    if (!data) return null
    const from = yearsAgo(10)
    const k = data.keyRates
    return [
      ridge('Fed funds', k.fedFunds, two, 365, from),
      ridge('2-year', k.y2, two, 365, from),
      ridge('10-year', k.y10, two, 365, from),
      ridge('30-year', k.y30, two, 365, from),
      ridge('10-year real', data.realRates.tipsReal10y, two, 365, from),
      ridge('breakeven', data.realRates.breakeven10y, two, 365, from),
      ridge('10y less 2y', data.spreads.spread10y2y, spread, 365, from),
    ]
  }, [data])

  return (
    <TabPage
      tab="rates"
      title="Interest rates"
      lead={
        key && lower != null
          ? `The Fed's range is ${lower.toFixed(2)}% to ${two(key.latest.fedFunds.value)}. The 10-year Treasury pays ${two(key.latest.y10.value)}, ${Math.abs(gap).toFixed(2)} points ${gap < 0 ? 'less' : 'more'} than the 2-year.`
          : 'What the Fed charges, what governments pay to borrow, and what lenders ask on top.'
      }
      ridges={ridges}
      years={10}
      caption="Teal is higher than a year ago, orange lower."
      span={control}
      figuresNote={`Change ${over}.`}
      figures={[
        keyFigure('Fed funds', cut(key?.fedFunds), two, 'points', 2),
        keyFigure('2-year', cut(key?.y2), two, 'points', 2),
        keyFigure('10-year', cut(key?.y10), two, 'points', 2),
        keyFigure('30-year', cut(key?.y30), two, 'points', 2),
        keyFigure('10-year less 2-year', cut(data?.spreads.spread10y2y), (v) => signed(v, 2), 'points', 2),
        keyFigure('10-year, real', cut(data?.realRates.tipsReal10y), two, 'points', 2),
      ]}
    >
      <Group title="The two rates that matter most" nav="Fed and 10-year">
        <ChartTile
          {...wide}
          tone="gold"
          label="Fed funds target range"
          value={key && lower != null ? `${lower.toFixed(2)}–${two(key.latest.fedFunds.value)}` : undefined}
          detail={meeting && `Next decision ${shortDate(meeting.date)}, ${days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`}`}
          lines={[
            { name: 'Top of range', data: cut(key?.fedFunds), kind: 'step', color: '#ffd07a' },
            { name: 'Bottom', data: cut(key?.fedFundsLower), kind: 'step', color: '#b98a3a' },
          ]}
          height={200}
          format={two}
          axis={(v) => `${v}%`}
          zero
          source="FRED: DFEDTARU and DFEDTARL"
          sourceHref="https://fred.stlouisfed.org/series/DFEDTARU"
        />
        <ChartTile
          {...wide}
          tone="violet"
          label="10-year Treasury yield"
          value={key && two(key.latest.y10.value)}
          detail={points(moveOver(key?.y10, 90), 'over 90 days')}
          lines={[{ name: '10-year', data: cut(key?.y10), kind: 'area' }]}
          height={200}
          format={two}
          axis={(v) => `${v}%`}
          marks={[{ y: 5, label: '5%, high' }, { y: 3, label: '3%, neutral' }]}
          note="The benchmark other assets are priced against. A high yield makes Bitcoin and growth stocks harder to justify."
          source="FRED: DGS10"
          sourceHref="https://fred.stlouisfed.org/series/DGS10"
        />
      </Group>

      <Group title="The yield curve">
        <Tile tone="ocean" className="sm:col-span-2 xl:col-span-4">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
            <Figure
              label="Treasury yields by maturity"
              value={data ? inverted(data.spreads.latest.spread10y2y.value) : '…'}
              detail={data && `10-year ${spread(data.spreads.latest.spread10y2y.value)} against the 2-year, ${spread(data.spreads.latest.spread10y3m.value)} against the 3-month`}
              big
              heading
            />
            {key && (
              <div className="flex flex-wrap gap-x-7 gap-y-3">
                <Figure label="2-year" value={two(key.latest.y2.value)} detail={points(key.latest.y2.change, 'on the day')} />
                {five != null && <Figure label="5-year" value={two(five)} />}
                <Figure label="10-year" value={two(key.latest.y10.value)} detail={points(key.latest.y10.change, 'on the day')} />
                <Figure label="30-year" value={two(key.latest.y30.value)} detail={points(key.latest.y30.change, 'on the day')} />
              </div>
            )}
          </div>
          <div className="mt-4">
            {snap ? (
              <CurveChart
                label={`Treasury yields by maturity on ${shortDate(snap.currentDate)}, and one and two years earlier`}
                steps={snap.points.map((p) => p.maturity)}
                format={two}
                curves={[
                  { name: `Now, ${shortDate(snap.currentDate)}`, values: snap.points.map((p) => p.current), color: '#ffffff', bold: true },
                  { name: `A year ago, ${long(snap.oneYearAgoDate)}`, values: snap.points.map((p) => p.oneYearAgo), color: '#6aabff' },
                  { name: `Two years ago, ${long(snap.twoYearsAgoDate)}`, values: snap.points.map((p) => p.twoYearsAgo), color: '#f0a93c' },
                ]}
              />
            ) : (
              <Waiting state={state} height={290} />
            )}
          </div>
          <p className="mt-2 text-xs text-white/75">An orange dot marks a maturity that pays less than the one before it, which is where the curve is inverted.</p>
        </Tile>
        <ChartTile
          {...full}
          tone="ember"
          label="10-year less 2-year"
          value={data && spread(data.spreads.latest.spread10y2y.value)}
          detail={points(data?.spreads.latest.spread10y2y.change, 'on the day')}
          stats={data && [{ label: '10-year less 3-month', value: spread(data.spreads.latest.spread10y3m.value), detail: points(data.spreads.latest.spread10y3m.change, 'on the day') }]}
          lines={[
            { name: 'Less 2-year', data: cut(data?.spreads.spread10y2y) },
            { name: 'Less 3-month', data: cut(data?.spreads.spread10y3m) },
          ]}
          height={220}
          format={(v) => signed(v, 2)}
          axis={(v) => signed(v, 1)}
          zones={[{ from: -99, to: 0, label: 'Inverted', color: '#ff8a5c' }]}
          bands={data?.recessionBands}
          bandLabel="Recession"
          note="An inverted curve has come 12 to 18 months before most US recessions."
          source="FRED: T10Y2Y and T10Y3M"
          sourceHref="https://fred.stlouisfed.org/series/T10Y2Y"
        />
      </Group>

      <Group title="Every key rate">
        <ChartTile
          {...full}
          tone="navy"
          label="Fed funds, top of range"
          value={key && two(key.latest.fedFunds.value)}
          stats={
            key && [
              { label: 'SOFR, overnight', value: two(key.latest.sofr.value) },
              { label: '2-year', value: two(key.latest.y2.value) },
              { label: '10-year', value: two(key.latest.y10.value) },
              { label: '20-year', value: two(key.latest.y20.value), detail: points(key.latest.y20.change, 'on the day') },
              { label: '30-year', value: two(key.latest.y30.value) },
            ]
          }
          lines={[
            { name: 'Fed funds', data: cut(key?.fedFunds), kind: 'step', bold: true },
            { name: '2-year', data: cut(key?.y2) },
            { name: '10-year', data: cut(key?.y10) },
            { name: '20-year', data: cut(key?.y20) },
            { name: '30-year', data: cut(key?.y30) },
            { name: 'SOFR', data: cut(key?.sofr) },
          ]}
          height={280}
          format={two}
          axis={(v) => `${v}%`}
          source="FRED: DFEDTARU, DGS2, DGS10, DGS20, DGS30 and SOFR"
        />
      </Group>

      <Group title="Stress in credit and bonds" nav="Credit stress">
        <ChartTile
          {...wide}
          tone="rose"
          label="High-yield spread over Treasuries"
          value={credit && two(credit.hyOas.value)}
          detail={credit && `${credit.hyOas.value < 3.5 ? 'Tight, lenders are relaxed' : credit.hyOas.value < 6 ? 'Normal' : 'Wide, a sign of stress'}. ${points(credit.hyOas.change, 'on the day')}`}
          stats={credit && [{ label: 'Investment grade', value: two(credit.igOas.value), detail: credit.igOas.value < 1.2 ? 'Tight' : credit.igOas.value < 2 ? 'Normal' : 'Wide' }]}
          lines={[
            { name: 'High yield', data: cut(data?.credit.hyOas), color: '#ffb0c8' },
            { name: 'Investment grade', data: cut(data?.credit.igOas), color: '#6aabff' },
          ]}
          height={200}
          format={two}
          axis={(v) => `${v}%`}
          marks={[{ y: 3.5, label: 'High yield is tight below 3.5%' }, { y: 6, label: 'Wide above 6%' }, { y: 9, label: 'Extreme above 9%' }]}
          note="The extra yield investors ask to lend to companies. It widens when they are worried."
          source="FRED: BAMLH0A0HYM2 and BAMLC0A0CM"
          sourceHref="https://fred.stlouisfed.org/series/BAMLH0A0HYM2"
        />
        <ChartTile
          {...wide}
          tone="plum"
          label="Bond market volatility (MOVE)"
          value={move ? move.value.toFixed(1) : undefined}
          detail={move && `${move.value < 60 ? 'Calm' : move.value < 100 ? 'Elevated' : 'Stressed'}. ${signed(move.change, 1)} on the day`}
          lines={[{ name: 'MOVE', data: cut(data?.move.history) }]}
          height={200}
          format={(v) => v.toFixed(1)}
          axis={(v) => String(v)}
          zones={[
            { from: 0, to: 60, label: 'Calm, below 60', color: '#3fcbb7' },
            { from: 60, to: 100, label: 'Elevated', color: '#ffc27a' },
            { from: 100, to: 999, label: 'Stressed, above 100', color: '#ff8a5c' },
          ]}
          note="The bond market's version of the VIX."
          source="Yahoo Finance: ^MOVE, delayed"
        />
      </Group>

      <Group title="After inflation">
        <ChartTile
          {...wide}
          tone="teal"
          label="10-year real yield"
          value={real && two(real.tipsReal10y.value)}
          detail={points(real?.tipsReal10y.change, 'on the day')}
          lines={[{ name: 'Real yield', data: cut(data?.realRates.tipsReal10y), kind: 'area' }]}
          height={200}
          format={two}
          axis={(v) => `${v}%`}
          marks={[{ y: 0, label: '0% real' }]}
          note="What a lender earns after inflation. Rising real yields weigh on gold and Bitcoin."
          source="FRED: DFII10"
          sourceHref="https://fred.stlouisfed.org/series/DFII10"
        />
        <ChartTile
          {...wide}
          tone="ember"
          label="Inflation the bond market expects"
          value={real && two(real.breakeven10y.value)}
          detail={points(real?.breakeven10y.change, 'on the day')}
          lines={[{ name: 'Breakeven', data: cut(data?.realRates.breakeven10y), kind: 'area' }]}
          height={200}
          format={two}
          axis={(v) => `${v}%`}
          marks={[{ y: 2, label: 'Fed’s 2% goal' }]}
          note="The 10-year breakeven. Real yield plus breakeven is roughly the ordinary yield."
          source="FRED: T10YIE"
          sourceHref="https://fred.stlouisfed.org/series/T10YIE"
        />
      </Group>
    </TabPage>
  )
}
