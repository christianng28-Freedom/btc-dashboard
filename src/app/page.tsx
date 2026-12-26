'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMarketHistory } from '@/hooks/useMarketHistory'
import { useMarkets } from '@/hooks/useMarkets'
import { usePrice } from '@/hooks/usePrice'
import { useMounted } from '@/hooks/useStoredState'
import { composeRead, type ReadInput } from '@/lib/calc/market-read'
import { deriveMoves, formatMoveSize, INSTRUMENT_BY_ID, type InstrumentId } from '@/lib/markets/instruments'
import type { MarketsData } from '@/app/api/markets/route'
import { AlertLevels } from '@/components/home/AlertLevels'
import { Backdrop, ExampleMix } from '@/components/home/Backdrop'
import { ClimateMap } from '@/components/home/ClimateMap'
import { ComingUp } from '@/components/home/ComingUp'
import { DataSources } from '@/components/home/DataSources'
import { Economy } from '@/components/home/Economy'
import { FocusChart } from '@/components/home/FocusChart'
import { Hero } from '@/components/home/Hero'
import { MovesTable, type MarketRow } from '@/components/home/MovesTable'
import { buttonClass, Panel, SectionTitle, Segmented, tileGrid } from '@/components/home/ui'
import { WeekMap } from '@/components/home/WeekMap'
import { Footer } from '@/components/look/TabPage'

/** Replace the Bitcoin close with the live price the top bar shows. */
function withLiveBitcoin(rows: MarketRow[], price: number, dayPct: number): MarketRow[] {
  if (!(price > 0)) return rows
  return rows.map((row) => {
    if (row.inst.id !== 'btc') return row
    const r = row.snap.range1y
    const snap = {
      ...row.snap,
      last: price,
      range1y: r && { ...r, low: Math.min(r.low, price), high: Math.max(r.high, price) },
    }
    return { inst: row.inst, snap, moves: { ...deriveMoves(row.inst, snap), daySize: dayPct } }
  })
}

function buildRead(rows: MarketRow[]) {
  const input = (id: InstrumentId): ReadInput | null => {
    const row = rows.find((r) => r.inst.id === id)
    if (!row || row.moves.weekSize == null || row.moves.timesUsual == null) return null
    return {
      size: row.moves.weekSize,
      sizeText: formatMoveSize(row.inst, Math.abs(row.moves.weekSize)).replace('+', ''),
      timesUsual: row.moves.timesUsual,
    }
  }
  return composeRead(input('spx'), {
    hy: input('hy'),
    vix: input('vix'),
    real10y: input('real10y'),
    dxy: input('dxy'),
  })
}

function Home({ data }: { data: MarketsData }) {
  const { price, changePercent } = usePrice()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])

  const closes = useMemo<MarketRow[]>(
    () =>
      data.instruments.map((snap) => {
        const inst = INSTRUMENT_BY_ID[snap.id]
        return { inst, snap, moves: deriveMoves(inst, snap) }
      }),
    [data],
  )
  const read = useMemo(() => buildRead(closes), [closes])
  const rows = withLiveBitcoin(closes, price, changePercent)

  const history = useMarketHistory()
  const [picked, setPicked] = useState<InstrumentId | null>(null)
  const [view, setView] = useState<'Map' | 'Table'>('Map')
  const detail = useRef<HTMLDivElement>(null)
  const showDetail = useCallback(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    detail.current?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
  }, [])
  const pickFromHero = useCallback(
    (id: InstrumentId) => {
      setPicked(id)
      showDetail()
    },
    [setPicked, showDetail],
  )
  // Until the reader picks one, show the market with the most unusual week
  const top = [...rows].sort((a, b) => (b.moves.timesUsual ?? 0) - (a.moves.timesUsual ?? 0))[0]
  const focus = rows.find((r) => r.inst.id === picked) ?? top

  return (
    <>
      <Hero
        read={read}
        regime={data.regime}
        weekAgo={data.regimeWeekAgo}
        rows={closes}
        history={history.data?.markets ?? null}
        selected={picked}
        onSelect={pickFromHero}
        onSkip={showDetail}
      />
      {/* Full width, so cards can tip forward past the margins without a sideways scrollbar */}
      <div className="-mx-2 overflow-x-clip px-2 sm:-mx-4 sm:px-4 lg:-mx-6 lg:px-6">
      <div ref={detail} className="mx-auto max-w-[1400px] pt-6">
        <SectionTitle aside={<Segmented label="View" options={['Map', 'Table']} value={view} onChange={setView} />}>What moved this week</SectionTitle>
        <div className={tileGrid}>
          {view === 'Map' ? (
            <div className="sm:col-span-2 xl:col-span-3">
              <WeekMap rows={rows} history={history.data?.markets ?? null} selected={focus.inst.id as InstrumentId} onSelect={setPicked} />
            </div>
          ) : (
            <Panel from="#1a2748" to="#111a30" className="sm:col-span-2 xl:col-span-3">
              <MovesTable rows={rows} />
            </Panel>
          )}
          {/* Beside the long table the chart keeps its height and follows the scroll */}
          <FocusChart
            row={focus}
            series={history.data?.markets[focus.inst.id as InstrumentId]}
            failed={history.isError}
            className={`sm:col-span-2 xl:col-span-1 ${view === 'Table' ? 'xl:sticky xl:top-0 xl:self-start' : ''}`}
          />
          {data.regime ? (
            <>
              <Backdrop regime={data.regime} className="sm:col-span-2" />
              <ExampleMix regime={data.regime} />
            </>
          ) : (
            <Panel from="#2b3350" to="#131b30" className="sm:col-span-2 xl:col-span-3">
              <h2 className="text-sm text-white/80">Backdrop for risk assets</h2>
              <p className="mt-2 text-sm text-white">Not shown, because too many of its inputs are missing. See data sources below.</p>
            </Panel>
          )}
          <AlertLevels rows={rows} />
        </div>
      </div>
      <ClimateMap gi={data.growthInflation} history={history.data ?? null} />
      <div className="mx-auto max-w-[1400px]">
        <Economy economy={data.economy} history={history.data?.economy ?? null} />
      </div>
      <ComingUp economy={data.economy} now={now} skyline={history.data?.markets.spx} />
      <div className="mx-auto max-w-[1400px] pt-6">
        <DataSources feeds={data.feeds} generatedAt={data.generatedAt} />
      </div>
      </div>
    </>
  )
}

function Skeleton() {
  return (
    <div role="status" aria-label="Loading market data">
      <div className="-mx-2 -mt-2 h-(--view) bg-linear-to-b from-[#111b38] via-[#33406f] to-page motion-safe:animate-pulse sm:-mx-4 sm:-mt-4 lg:-mx-6 lg:-mt-6" />
      <div className="mx-auto mt-5 h-[26rem] max-w-[1400px] rounded-2xl bg-surface" />
    </div>
  )
}

export default function HomePage() {
  const { data, isError, refetch, isFetching } = useMarkets()
  // Dates and times follow the reader's clock, so wait for the browser
  const mounted = useMounted()

  return (
    <div>
      {mounted && data ? (
        <>
          {isError && (
            <p role="alert" className="mb-6 text-sm text-serious">
              ▲ The last refresh failed, so these figures may be out of date.
            </p>
          )}
          <Home data={data} />
        </>
      ) : isError ? (
        <div role="alert" className="mx-auto max-w-[1400px] rounded-2xl bg-surface p-6">
          <p className="text-[15px] text-ink">The market data did not load.</p>
          <p className="mt-1 mb-4 text-sm text-ink-2">The data sources may be down for a moment. Try again shortly.</p>
          <button className={buttonClass} onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? 'Trying…' : 'Try again'}
          </button>
        </div>
      ) : (
        <Skeleton />
      )}

      <Footer />
    </div>
  )
}
