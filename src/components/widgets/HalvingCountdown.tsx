'use client'
import { Figure } from '@/components/home/ui'
import { candleDate, dollars } from '@/components/look/series'
import { type State, Tile, Waiting } from '@/components/look/tiles'
import { useHalving } from '@/hooks/useHalving'
import type { OHLCV } from '@/lib/types'

const PAST = [
  { name: '1st', date: '2012-11-28', price: 12, peak: 1163, peakDate: '2013-11-30' },
  { name: '2nd', date: '2016-07-09', price: 650, peak: 19783, peakDate: '2017-12-17' },
  { name: '3rd', date: '2020-05-11', price: 8572, peak: 69000, peakDate: '2021-11-10' },
]
const FOURTH = { name: '4th', date: '2024-04-20', price: 63500 }
const DAY = 86_400_000
const CYCLE = 1461
const long = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)

/** How far the present cycle has run, above the ones before it, all on one scale of days. */
export function HalvingCountdown({ candles }: { candles: OHLCV[] }) {
  const { data, isError } = useHalving()
  const state: State = data ? 'ready' : isError ? 'error' : 'loading'
  const since = candles.filter((c) => candleDate(c.time) >= FOURTH.date)
  const top = since.length ? since.reduce((a, b) => (b.high > a.high ? b : a)) : null
  const cycles = [...PAST.map((p) => ({ ...p, soFar: false })), ...(top ? [{ ...FOURTH, peak: top.high, peakDate: candleDate(top.time), soFar: true }] : [])]
  const average = PAST.reduce((sum, p) => sum + days(p.date, p.peakDate), 0) / PAST.length

  return (
    <Tile tone="gold" className="sm:col-span-2 xl:col-span-4">
      {data ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <Figure big heading label="Next halving" value={`${data.daysToNextHalving.toLocaleString('en-GB')} days`} detail={`About ${long(data.estimatedNextHalvingDate)}, at block 1,050,000`} />
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              <Figure label="Through this cycle" value={`${data.epochProgressPct.toFixed(1)}%`} />
              <Figure label="Current block" value={data.blockHeight.toLocaleString('en-GB')} />
              <Figure label="Blocks to go" value={data.blocksRemaining.toLocaleString('en-GB')} />
              <Figure label="Since the last" value={`${data.daysSinceLastHalving.toLocaleString('en-GB')} days`} />
            </div>
          </div>
          <div className="mt-6 space-y-4">
            {cycles.map((c) => {
              const peak = days(c.date, c.peakDate)
              const run = c.soFar ? data.daysSinceLastHalving : CYCLE
              return (
                <div key={c.name} className="grid items-center gap-x-5 gap-y-1.5 md:grid-cols-[11rem_1fr_18rem]">
                  <p className="text-sm text-white/85"><span className="font-semibold text-white">{c.name} halving</span> {long(c.date)}</p>
                  <div className="relative h-3.5 rounded-full bg-black/25" aria-hidden>
                    <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, (run / CYCLE) * 100)}%`, background: c.soFar ? 'linear-gradient(to right, #ffb14d66, #ffd07a)' : 'rgba(255,255,255,0.16)' }} />
                    <div className="absolute top-1/2 size-4 -translate-1/2 rounded-full border-2 border-[#3a2a18] bg-white" style={{ left: `${(peak / CYCLE) * 100}%` }} />
                  </div>
                  <p className="text-sm text-white/85 tabular-nums">
                    {dollars(c.price)} to <span className="font-semibold text-white">{dollars(Math.round(c.peak))}</span>, day {peak}{c.soFar && ' so far'}
                  </p>
                </div>
              )
            })}
          </div>
          <p className="mt-5 text-xs leading-relaxed text-white/75">The white dot marks each cycle&apos;s highest price. The first three came about {Math.round(average / 10) * 10} days after the halving. Every bar is one four-year cycle.</p>
        </>
      ) : (
        <Waiting state={state} height={260} />
      )}
    </Tile>
  )
}
