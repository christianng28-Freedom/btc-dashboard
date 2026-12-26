'use client'
import { useMemo } from 'react'
import type { Series } from '@/app/api/markets/history/route'
import { useSize } from '@/hooks/useSize'
import { treemap } from '@/lib/calc/treemap'
import { formatMoveSize, type InstrumentId } from '@/lib/markets/instruments'
import { tileFill } from './color'
import type { MarketRow } from './MovesTable'
import { shortName } from './names'

// Keeps quiet markets big enough to read, with more help on a phone
const minWeight = (width: number) => (width < 480 ? 0.9 : 0.55)
const GAP = 4

function Spark({ series, w, h }: { series: Series; w: number; h: number }) {
  const cut = Date.parse(series[series.length - 1][0]) - 92 * 86_400_000
  const pts = series.filter(([d]) => Date.parse(d) >= cut)
  const vals = pts.map(([, v]) => v)
  const lo = Math.min(...vals)
  const span = Math.max(...vals) - lo || 1
  const d = pts
    .map(([, v], i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * w).toFixed(1)} ${(h - 2 - ((v - lo) / span) * (h - 4)).toFixed(1)}`)
    .join('')
  return (
    <svg width={w} height={h} className="absolute inset-x-0 bottom-0" aria-hidden>
      <path d={`${d}L${w} ${h}L0 ${h}Z`} fill="#fff" fillOpacity="0.1" />
      <path d={d} fill="none" stroke="#fff" strokeOpacity="0.75" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}

export function WeekMap({
  rows,
  history,
  selected,
  onSelect,
}: {
  rows: MarketRow[]
  history: Partial<Record<InstrumentId, Series>> | null
  selected: InstrumentId
  onSelect: (id: InstrumentId) => void
}) {
  const [ref, size] = useSize<HTMLDivElement>()
  const tiles = useMemo(() => {
    const weight = (r: MarketRow) => Math.max(minWeight(size.width), r.moves.timesUsual ?? 0)
    return treemap([...rows].sort((a, b) => weight(b) - weight(a)), weight, size.width, size.height)
  }, [rows, size.width, size.height])

  return (
    <div>
      <div ref={ref} className="relative h-[560px] sm:h-[400px] xl:h-[340px]">
        {tiles.map(({ item: { inst, moves }, x, y, w, h }) => {
          const id = inst.id as InstrumentId
          const roomy = w > 98 && h > 92
          const name = roomy && w > 170 ? inst.name.replace(/ \(.*/, '') : shortName(inst)
          const series = history?.[id]
          const move = moves.weekSize == null ? 'n/a' : formatMoveSize(inst, moves.weekSize)
          return (
            <button
              key={id}
              onClick={() => onSelect(id)}
              aria-pressed={selected === id}
              aria-label={`${inst.name}, ${move} this week${moves.timesUsual == null ? '' : `, ${moves.timesUsual.toFixed(1)} times its usual week`}`}
              className={`scrub-tile absolute overflow-hidden rounded-lg text-left text-white transition-[filter] hover:brightness-125 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-white ${
                selected === id ? 'z-10 ring-2 ring-white' : ''
              }`}
              style={{ left: x, top: y, width: w - GAP, height: h - GAP, background: tileFill(moves.weekSize, moves.timesUsual) }}
            >
              {roomy && series && <Spark series={series} w={w - GAP} h={(h - GAP) * 0.4} />}
              <span className={`absolute ${roomy ? 'top-2.5 left-3' : w < 66 ? 'top-1.5 left-1' : 'top-1.5 left-2'} right-0`}>
                <span className={`block leading-tight ${roomy ? 'text-sm' : 'text-xs'}`}>{name}</span>
                <span
                  className={`block font-(family-name:--font-display) font-bold tracking-tight ${
                    roomy ? (w > 170 ? 'mt-0.5 text-[28px] leading-tight' : 'mt-0.5 text-[22px] leading-tight') : w < 56 ? 'text-[13px] leading-tight' : 'text-sm leading-tight sm:text-[15px]'
                  }`}
                >
                  {move}
                </span>
                {roomy && moves.timesUsual != null && h > 140 && w > 150 && (
                  <span className="mt-0.5 block text-[13px] text-white/90">{moves.timesUsual.toFixed(1)}× its usual week</span>
                )}
              </span>
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-ink-2">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-[#00857a]" /> Rose
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-[#bb4a1c]" /> Fell
        </span>
        <span>Bigger and brighter means more unusual. Pick a tile to see its chart.</span>
      </div>
    </div>
  )
}
