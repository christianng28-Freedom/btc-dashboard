'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ScoreTile } from '@/components/dashboard/ScoreScale'
import { type KeyFigure, keyFigure } from '@/components/look/KeyFigures'
import { dated, dollars, latest, ridge, yearsAgo } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import { ChartTile, pct, stateOf } from '@/components/look/tiles'
import type { Point } from '@/components/look/TimeChart'
import { useSpan } from '@/components/look/useSpan'
import { useExtendedHistory } from '@/hooks/useExtendedHistory'
import { useNuplData } from '@/hooks/useNuplData'
import { useOnChainScore } from '@/hooks/useOnChainScore'
import { calcSMA } from '@/lib/calc/sma'

const NATIVE_W = 1440
const NATIVE_H = 800

// Every charts.checkonchain.com URL is an ~800-byte GitHub Pages wrapper whose
// only content is a nested iframe of the real Plotly document on
// charts-cdn.checkonchain.com (identical path). Embedding the CDN document
// directly removes one full navigation (DNS + TLS + a Fastly round trip) from
// each chart's critical path. The CDN sends no X-Frame-Options or
// frame-ancestors restriction. The "checkonchain.com" link below each chart
// keeps the canonical wrapper URL. If CheckOnChain ever locks the CDN down,
// set EMBED_CDN_DIRECTLY to false to go back through the wrapper.
const EMBED_CDN_DIRECTLY = true
const WRAPPER_ORIGIN = 'https://charts.checkonchain.com/'
const CDN_ORIGIN = 'https://charts-cdn.checkonchain.com/'

function embedUrl(src: string): string {
  return EMBED_CDN_DIRECTLY ? src.replace(WRAPPER_ORIGIN, CDN_ORIGIN) : src
}

// ---------------------------------------------------------------------------
// Load scheduler
//
// Each chart is a 0.5–1.5 MB (compressed) Plotly document served with
// Cache-Control: no-cache, plus Plotly.js and a render that all run on the one
// renderer main thread Chrome gives the checkonchain.com site. With native
// loading="lazy" the browser kicked off ~10 of them at once, so the charts on
// screen shared bandwidth with charts below the fold and queued behind each
// other's Plotly work: the first chart appeared late and the rest arrived in
// a random order. This queue starts at most MAX_CONCURRENT iframes at a time,
// closest to the viewport first, and frees a slot when the iframe fires load
// or after SLOT_TIMEOUT_MS, so one stalled origin response (observed at 30 s+
// for some charts) cannot hold everything else up.
// ---------------------------------------------------------------------------
const MAX_CONCURRENT = 3
const SLOT_TIMEOUT_MS = 10_000
// Start queueing charts this far outside the viewport (IntersectionObserver
// rootMargin) so the next row is usually ready before it scrolls into view.
const QUEUE_AHEAD_MARGIN = '50% 0px'

const pendingLoads = new Map<HTMLElement, () => void>()
let activeLoads = 0

function distanceFromViewport(el: HTMLElement): number {
  const rect = el.getBoundingClientRect()
  if (rect.bottom < 0) return -rect.bottom
  if (rect.top > window.innerHeight) return rect.top - window.innerHeight
  return 0
}

function pumpLoadQueue() {
  while (activeLoads < MAX_CONCURRENT && pendingLoads.size > 0) {
    const [next] = [...pendingLoads.keys()]
      .map((el) => ({ el, distance: distanceFromViewport(el), top: el.getBoundingClientRect().top }))
      .sort((a, b) => a.distance - b.distance || a.top - b.top)
    const start = pendingLoads.get(next.el)
    pendingLoads.delete(next.el)
    if (!start) continue
    activeLoads++
    start()
  }
}

function requestLoadSlot(el: HTMLElement, start: () => void) {
  pendingLoads.set(el, start)
  pumpLoadQueue()
}

function cancelLoadRequest(el: HTMLElement) {
  pendingLoads.delete(el)
}

function releaseLoadSlot() {
  activeLoads = Math.max(0, activeLoads - 1)
  pumpLoadQueue()
}

type LoadPhase = 'queued' | 'loading' | 'loaded'

function CheckOnChainChart({ path, label }: { path: string; label: string }) {
  const src = `${WRAPPER_ORIGIN}btconchain/${path}`
  const title = `${label}, by CheckOnChain`
  const wrapperRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [phase, setPhase] = useState<LoadPhase>('queued')
  const [attempt, setAttempt] = useState(0)
  const [slow, setSlow] = useState(false)
  const holdsSlot = useRef(false)

  useEffect(() => {
    const el = wrapperRef.current
    if (!el) return
    const obs = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width
      // Guard against display:none reporting 0 width — preserve last valid scale
      if (w > 0) setScale(w / NATIVE_W)
    })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  const releaseSlot = useCallback(() => {
    if (!holdsSlot.current) return
    holdsSlot.current = false
    releaseLoadSlot()
  }, [])

  // Wait for a load slot while near the viewport. Withdraw when scrolled away
  // or hidden (a display:none panel reports no intersection) so the charts
  // actually on screen always go first.
  useEffect(() => {
    if (phase !== 'queued') return
    const el = wrapperRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]
        if (!entry) return
        if (entry.isIntersecting) {
          requestLoadSlot(el, () => {
            holdsSlot.current = true
            setPhase('loading')
          })
        } else {
          cancelLoadRequest(el)
        }
      },
      { rootMargin: QUEUE_AHEAD_MARGIN },
    )
    observer.observe(el)
    return () => {
      observer.disconnect()
      cancelLoadRequest(el)
    }
  }, [phase])

  // Free the slot after a timeout so a stalled origin can't block the queue.
  // The frame keeps loading in the background; the user can also retry.
  useEffect(() => {
    if (phase !== 'loading') return
    const timer = setTimeout(() => {
      releaseSlot()
      setSlow(true)
    }, SLOT_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [phase, releaseSlot])

  // Never leave a slot held by an unmounted frame.
  useEffect(() => releaseSlot, [releaseSlot])

  const handleLoad = useCallback(() => {
    setPhase('loaded')
    setSlow(false)
    releaseSlot()
  }, [releaseSlot])

  const retry = useCallback(() => {
    releaseSlot()
    setSlow(false)
    setAttempt((n) => n + 1)
    setPhase('queued')
  }, [releaseSlot])

  const loaded = phase === 'loaded'

  return (
    <figure className="overflow-hidden rounded-2xl bg-linear-160 from-[#14475a] to-[#111b34] p-3 sm:p-4">
      <figcaption className="mb-2 flex items-baseline justify-between gap-4">
        <h3 className="text-[15px] font-semibold text-white">{label}</h3>
        <a href={src} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs text-white/75 underline decoration-white/30 underline-offset-2 hover:text-white" aria-label={`Open ${label} on CheckOnChain`}>
          CheckOnChain ↗
        </a>
      </figcaption>
      <div ref={wrapperRef} className="relative w-full overflow-hidden rounded-lg" style={{ height: Math.round(NATIVE_H * scale) }}>
        {phase !== 'queued' && (
          <iframe
            key={attempt}
            src={embedUrl(src)}
            title={title}
            onLoad={handleLoad}
            scrolling="no"
            style={{
              width: NATIVE_W,
              height: NATIVE_H,
              border: 'none',
              display: 'block',
              colorScheme: 'light',
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              // Dark text on a clear page becomes light text on this tile. The
              // half turn puts the hues back where they were.
              filter: 'invert(1) hue-rotate(180deg) brightness(1.35)',
              opacity: loaded ? 1 : 0,
              transition: 'opacity 400ms ease-out',
            }}
          />
        )}
        {!loaded && (
          <div role="status" className={`absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-lg px-6 text-center text-sm text-white/80 ${phase === 'loading' && !slow ? 'shimmer' : 'bg-black/15'}`}>
            {phase === 'queued' ? 'Waiting its turn' : slow ? 'CheckOnChain is slow to answer' : 'Loading'}
            {slow && (
              <button type="button" onClick={retry} className="min-h-8 rounded-md border border-white/25 px-3 text-sm text-white hover:bg-white/10">
                Try again
              </button>
            )}
          </div>
        )}
      </div>
    </figure>
  )
}

/** Every chart, by section: its page on CheckOnChain and its name here. */
const SECTIONS: Array<{ nav: string; name: string; charts: Array<[path: string, name: string]> }> = [
  {
    nav: 'Fair value',
    name: 'Fair value and cycle',
    charts: [
      ['pricing/pricing_mvrv_bands/pricing_mvrv_bands_light.html', 'MVRV pricing bands'],
      ['unrealised/nupl_bycohort/nupl_bycohort_light.html', 'NUPL by group of holders'],
      ['pricing/ism_pmi_bitcoin/ism_pmi_bitcoin_light.html', 'Long-run trend against ISM surveys'],
      ['pricing/pricing_mayermultiple/pricing_mayermultiple_light.html', 'Mayer multiple'],
      ['pricing/pricing_magiclines/pricing_magiclines_light.html', 'Key moving averages'],
      ['unrealised/mvrv_aviv_1/mvrv_aviv_1_light.html', 'True market mean and AVIV ratio'],
    ],
  },
  {
    nav: 'Holders',
    name: 'New and old holders',
    charts: [
      ['supply/binaryspending_indicator/binaryspending_indicator_light.html', 'Long-term holders spending'],
      ['unrealised/mvrv_sth/mvrv_sth_light.html', 'Short-term holders’ cost and MVRV'],
      ['supply/rhodl/rhodl_light.html', 'RHODL ratio'],
    ],
  },
  {
    nav: 'Age of coins',
    name: 'Age of coins',
    charts: [
      ['supply/rcap_hodlwave_bycohort/rcap_hodlwave_bycohort_light.html', 'HODL waves'],
      ['supply/distribution_waves_0/distribution_waves_0_light.html', 'Wallet waves'],
      ['supply/breakdown_lthsth_pnl_0/breakdown_lthsth_pnl_0_light.html', 'Long and short-term holders in profit or loss'],
    ],
  },
  {
    nav: 'Profit and loss',
    name: 'Profit and loss',
    charts: [
      ['realised/sopr/sopr_light.html', 'SOPR'],
      ['realised/sellsideriskratio_all/sellsideriskratio_all_light.html', 'Sell-side risk ratio'],
      ['pricing/pricing_realisedcap/pricing_realisedcap_light.html', 'Realised cap'],
      ['realised/netrealisedpnl_usd/netrealisedpnl_usd_light.html', 'Net realised profit or loss, in dollars'],
      ['realised/netrealisedpnl_btc/netrealisedpnl_btc_light.html', 'Net realised profit or loss, in bitcoin'],
      ['urpd/urpd/urpd_light.html', 'Price at which coins last moved (URPD)'],
    ],
  },
  {
    nav: 'ETFs',
    name: 'ETFs and flows',
    charts: [
      ['etfs/etf_balance_0/etf_balance_0_light.html', 'Bitcoin held by ETFs'],
      ['etfs/etf_flows_1_1w/etf_flows_1_1w_light.html', 'Weekly ETF flows, in dollars'],
      ['etfs/aggregate_volume/aggregate_volume_light.html', 'Trading volume: spot, futures, ETF and on-chain'],
    ],
  },
  {
    nav: 'Miners',
    name: 'Miners and stablecoins',
    charts: [
      ['mining/puellmultiple/puellmultiple_light.html', 'Puell multiple'],
      ['mining/hashribbons/hashribbons_light.html', 'Hash rate ribbons'],
      ['mining/hashprice/hashprice_light.html', 'Hash price'],
      ['stablecoins/stablecoin_dominance_supply_0/stablecoin_dominance_supply_0_light.html', 'Stablecoin supply'],
      ['stablecoins/stablecoin_netposchange_30/stablecoin_netposchange_30_light.html', 'Stablecoins: 30-day change'],
      ['stablecoins/stablecoins_ssr_oscillator/stablecoins_ssr_oscillator_light.html', 'Stablecoin supply ratio'],
    ],
  },
]

const plain = (v: number) => v.toFixed(2)
const share = (v: number) => pct(v * 100, 0)

export function OnChainContent() {
  const { cut, over, control } = useSpan('on-chain', ['1Y', '2Y', '4Y', 'All'], '4Y')
  const score = useOnChainScore()
  const nuplQuery = useNuplData()
  const { candles, isError } = useExtendedHistory()

  const s = useMemo(() => {
    const close = new Map(candles.map((c) => [c.time, c.close]))
    const over = (days: number) => dated(calcSMA(candles, days).filter((d) => close.has(d.time)), (d) => close.get(d.time)! / d.value)
    const rows = nuplQuery.data ?? []
    const average = (days: number) => dated(calcSMA(candles, days), (d) => d.value)
    return {
      price: dated(candles, (c) => c.close),
      // What every coin cost when it last moved, on average
      paid: dated(rows.filter((r) => r.mvrv > 0), (r) => r.price / r.mvrv),
      days200: average(200),
      weeks200: average(1400),
      mayer: over(200),
      weeks: over(1400),
      nupl: dated(rows, (r) => r.nupl),
      mvrv: dated(rows, (r) => r.mvrv),
    }
  }, [candles, nuplQuery.data])

  const ridges = useMemo(() => {
    if (!s.price.length || !s.nupl.length) return null
    const from = yearsAgo(4)
    return [
      ridge('Price', s.price, (v) => dollars(Math.round(v)), 91, from),
      ridge('Mayer multiple', s.mayer, plain, 91, from),
      ridge('Against 200 weeks', s.weeks, plain, 91, from),
      ridge('MVRV', s.mvrv, plain, 91, from),
      ridge('NUPL', s.nupl, share, 91, from),
    ]
  }, [s])

  const [nupl, mvrv, mayer, weeks] = [s.nupl, s.mvrv, s.mayer, s.weeks].map((d: Point[]) => latest(d)?.value)
  const now = latest(s.price)?.value
  /** A level in dollars, and where the price is against it. */
  const level = (label: string, series: Point[]): KeyFigure => {
    const at = latest(series)?.value
    if (!at || !now) return { label }
    const gap = Math.round((now / at - 1) * 100)
    return { label, value: dollars(Math.round(at)), series: cut(series), detail: gap ? `Price is ${Math.abs(gap)}% ${gap < 0 ? 'below' : 'above'}` : 'Level with the price' }
  }
  const chain = stateOf(nuplQuery)
  const market = candles.length ? 'ready' : isError ? 'error' : 'loading'

  return (
    <TabPage
      tab="on-chain"
      title="On-chain"
      lead={
        score && mvrv != null
          ? `Bitcoin trades at ${plain(mvrv)} times what holders paid for it on average. The on-chain score is ${Math.round(score.totalScore)} out of 100: ${score.label.toLowerCase()}.`
          : 'What holders paid, what they hold and what they are doing with it.'
      }
      ridges={ridges}
      years={4}
      caption="Teal is higher than three months ago, orange lower."
      span={control}
      figuresNote={`Change ${over}.`}
      figures={[
        keyFigure('Price', cut(s.price), (v) => dollars(Math.round(v))),
        level('Average price paid', s.paid),
        level('200-day average', s.days200),
        level('200-week average', s.weeks200),
        { label: 'In profit on paper', value: nupl == null ? undefined : share(nupl), series: cut(s.nupl), detail: 'Of all bitcoin’s value' },
        { label: 'On-chain score', value: score && String(Math.round(score.totalScore)), detail: score?.label },
      ]}
    >
      <Group title="What the chain says" nav="Readings">
        <ChartTile
          tone="teal" state={chain} label="MVRV" value={mvrv == null ? undefined : plain(mvrv)}
          detail={mvrv == null ? undefined : Math.abs(mvrv - 1) < 0.02 ? 'Level with what holders paid' : mvrv < 1 ? '▼ Below what holders paid' : mvrv > 3 ? '▲ Far above what holders paid' : 'Above what holders paid'}
          lines={[{ name: 'MVRV', data: cut(s.mvrv) }]} height={120} bare log format={plain} marks={[{ y: 1, label: '' }]}
          note="Market value over what every coin last changed hands for. At the dotted line the two are equal." source="CoinMetrics"
        />
        <ChartTile
          tone="ocean" state={chain} label="NUPL" value={nupl == null ? undefined : share(nupl)}
          detail={nupl == null ? undefined : Math.abs(nupl) < 0.02 ? 'Holders are at break-even overall' : nupl < 0 ? '▼ Holders are at a loss overall' : nupl > 0.75 ? '▲ Euphoria' : 'Holders are in profit overall'}
          lines={[{ name: 'NUPL', data: cut(s.nupl) }]} height={120} bare format={share} marks={[{ y: 0, label: '' }]}
          note="Paper profit as a share of market value. Over 75% has meant euphoria." source="CoinMetrics"
        />
        <ChartTile
          tone="violet" state={market} label="Mayer multiple" value={mayer == null ? undefined : plain(mayer)}
          detail={mayer == null ? undefined : mayer > 2.4 ? '▲ Where past bubbles formed' : mayer < 1 ? '▼ Below the 200-day average' : 'Above the 200-day average'}
          lines={[{ name: 'Mayer multiple', data: cut(s.mayer) }]} height={120} bare log format={plain} marks={[{ y: 1, label: '' }]}
          note="Price over its 200-day average. Over 2.4 has marked bubbles." source="Yahoo Finance"
        />
        <ChartTile
          tone="navy" state={market} label="Against 200 weeks" value={weeks == null ? undefined : plain(weeks)}
          detail={weeks == null ? undefined : weeks < 1 ? '▼ Below the 200-week average' : 'Above the 200-week average'}
          lines={[{ name: 'Price over average', data: cut(s.weeks) }]} height={120} bare log format={plain} marks={[{ y: 1, label: '' }]}
          note="Price over its 200-week average, where past lows formed." source="Yahoo Finance"
        />
        <ScoreTile
          className="sm:col-span-2 xl:col-span-4"
          tone="teal"
          name="On-chain score"
          score={score?.totalScore ?? null}
          note={score && score.indicatorCount < 7 ? `Only ${score.indicatorCount} of its 7 inputs have loaded.` : 'Seven inputs, each scored by a fixed rule.'}
          inputs={
            score
              ? [
                  { label: 'Mayer multiple', score: score.mayerMultipleScore, weight: '17%' },
                  { label: 'Against 200 weeks', score: score.wmaRatioScore, weight: '17%' },
                  { label: 'NUPL', score: score.nuplScore, weight: '22%' },
                  { label: 'MVRV', score: score.mvrvScore, weight: '17%' },
                  { label: 'Rainbow band', score: score.rainbowBandScore, weight: '11%' },
                  { label: 'Halving cycle', score: score.halvingCycleScore, weight: '9%' },
                  { label: 'Price against its peak', score: score.priceVsAthScore, weight: '7%' },
                ]
              : []
          }
        />
      </Group>

      {SECTIONS.map(({ nav, name, charts }, i) => (
        <Group key={nav} title={name} nav={nav} note={i ? undefined : 'From here down the charts are CheckOnChain’s own, and keep their own dates.'} grid="grid gap-3 sm:gap-4 lg:grid-cols-2">
          {charts.map(([path, label]) => (
            <CheckOnChainChart key={path} path={path} label={label} />
          ))}
        </Group>
      ))}
    </TabPage>
  )
}
