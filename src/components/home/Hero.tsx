import { useMemo } from 'react'
import type { Series } from '@/app/api/markets/history/route'
import { useRise } from '@/hooks/useRise'
import { REGIME_BAND_EDGES, type Regime } from '@/lib/calc/regime'
import type { MarketRead } from '@/lib/calc/market-read'
import type { InstrumentId } from '@/lib/markets/instruments'
import { PAGE, skyFor, type Sky } from './color'
import { Landscape } from './Landscape'
import type { MarketRow } from './MovesTable'

const R = 250
const CX = 290
const CY = 270
/** A point on the sun's path: score 1 sits on the horizon, 10 is overhead. */
const onPath = (score: number, r = R) => {
  const a = (((score - 1) / 9) * Math.PI) / 2
  return [CX - r * Math.cos(a), CY - r * Math.sin(a)] as const
}

function SunGauge({ regime, weekAgo, sky }: { regime: Regime; weekAgo: number | null; sky: Sky }) {
  // The sun climbs from the horizon to today's score
  const shown = useRise(regime.score, 1)
  const [x, y] = onPath(shown)
  const change = weekAgo == null ? null : Math.round((regime.score - weekAgo) * 10) / 10
  const [x0, y0] = onPath(1)
  const [x1, y1] = onPath(10)
  return (
    <div className="relative w-[250px] sm:w-[330px]">
      <svg viewBox="0 0 330 290" className="block w-full overflow-visible" aria-hidden>
        <defs>
          <radialGradient id="sun-glow">
            <stop offset="0" stopColor={sky.sun} stopOpacity="0.55" />
            <stop offset="0.35" stopColor={sky.sun} stopOpacity="0.16" />
            <stop offset="1" stopColor={sky.sun} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx={x} cy={y} r="190" fill="url(#sun-glow)" />
        <path d={`M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1}`} fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="2 6" strokeLinecap="round" />
        {[1, ...REGIME_BAND_EDGES, 10].map((s) => {
          const [a, b] = onPath(s, R - 5)
          const [c, d] = onPath(s, R + 5)
          return <line key={s} x1={a} y1={b} x2={c} y2={d} stroke="#fff" strokeOpacity="0.6" strokeWidth="1.5" />
        })}
        <circle cx={x} cy={y} r="21" fill={sky.sun} />
      </svg>
      <span className="absolute bottom-0 left-[14%] text-xs text-white/85">1 hostile</span>
      <span className="absolute top-0 right-0 text-xs text-white/85">10 supportive</span>
      <div className="absolute right-0 bottom-[4%] text-right sm:bottom-[9%] text-white">
        <div className="text-sm text-white/85">Backdrop for risk assets</div>
        <div className="font-(family-name:--font-display) text-[64px] leading-[0.95] sm:text-[84px] font-bold tracking-tight">
          <span aria-hidden>{shown.toFixed(1)}</span>
          <span className="sr-only">{regime.score.toFixed(1)}</span>
        </div>
        <div className="text-lg font-semibold">{regime.label}</div>
        {change != null && (
          <div className="text-sm text-white/85">
            {change === 0 ? 'same as last week' : `${change > 0 ? 'up' : 'down'} from ${weekAgo!.toFixed(1)} last week`}
          </div>
        )}
      </div>
    </div>
  )
}

export function Hero({
  read,
  regime,
  weekAgo,
  rows,
  history,
  selected,
  onSelect,
  onSkip,
}: {
  read: MarketRead | null
  regime: Regime | null
  weekAgo: number | null
  rows: MarketRow[]
  history: Partial<Record<InstrumentId, Series>> | null
  selected: InstrumentId | null
  onSelect: (id: InstrumentId) => void
  onSkip: () => void
}) {
  // Kept stable so live price ticks do not rebuild the landscape
  const score = regime?.score ?? null
  const sky = useMemo(() => skyFor(score), [score])
  return (
    <div className="relative -mx-2 -mt-2 sm:-mx-4 sm:-mt-4 lg:-mx-6 lg:-mt-6">
      {/* Holds still while the reader scrolls the length of the spacer below. Landscape
          turns that scroll into the flight and shares it as --flown, 0 to 1. */}
      <section
        data-pinned
        className="sticky top-0 min-h-(--view) overflow-hidden"
        style={{ background: `linear-gradient(to bottom, ${sky.top}, ${sky.mid} 38%, ${sky.horizon} 74%, ${PAGE})` }}
      >
        {history && <Landscape rows={rows} history={history} sky={sky} selected={selected} onSelect={onSelect} />}
        {history && (
          <>
            <p className="pointer-events-none absolute bottom-12 left-[calc(min(84%,100%-195px)+22px)] hidden pr-3 text-xs leading-snug text-white/80 opacity-[calc(1-var(--flown,0)*6)] in-data-flat:invisible md:block">
              Each ridge is one market. The most unusual weeks stand in front.
            </p>
            <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--seen,100%)-5.25rem)] translate-y-[calc((1-var(--flown,0))*3rem)] px-4 text-white opacity-[calc((var(--flown,0)-0.74)*5)] motion-reduce:hidden sm:px-8">
              <p className="font-(family-name:--font-display) text-xl font-bold tracking-tight sm:text-2xl">
                Every market, side by side
              </p>
              <p className="mt-0.5 text-sm text-white/85">Most unusual week at the front. Pick a ridge for its chart.</p>
            </div>
          </>
        )}
        <div className="pointer-events-none relative mx-auto flex max-w-[1400px] flex-col justify-between gap-5 px-4 pt-6 pb-[300px] sm:px-8 md:flex-row md:gap-6 md:pt-10 md:pb-[365px]">
          <div className="will-change-[transform,opacity] max-w-[620px] translate-y-[calc(var(--flown,0)*-9rem)] opacity-[calc(1-var(--flown,0)*3.6)]">
            <p className="text-sm text-white/85">
              {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <h1 className="mt-3 font-(family-name:--font-display) text-[34px] leading-[1.08] font-bold tracking-tight text-balance text-white [font-stretch:112%] sm:text-[36px] xl:text-[46px]">
              {read?.headline ?? 'Not enough market data arrived to write a summary.'}
            </h1>
            {read && <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-white/90">{read.detail}</p>}
            <button
              onClick={onSkip}
              className="pointer-events-auto mt-5 inline-flex min-h-10 items-center rounded-full bg-white px-5 text-sm font-semibold text-[#0c1424] transition-transform hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
            >
              See what moved
            </button>
          </div>
          {regime && (
            <div className="will-change-[transform,opacity] translate-y-[calc(var(--flown,0)*-22rem)] self-end opacity-[calc(1-var(--flown,0)*2.6)] md:self-start">
              <SunGauge regime={regime} weekAgo={weekAgo} sky={sky} />
            </div>
          )}
        </div>
      </section>
      <div className="h-[110vh] motion-reduce:hidden in-data-flat:hidden" aria-hidden />
    </div>
  )
}
