'use client'
import { useState } from 'react'
import { useSize } from '@/hooks/useSize'
import { shortDollars } from '@/components/look/series'
import { treemap } from '@/lib/calc/treemap'

export interface Asset {
  name: string
  value: number
  color: string
  source: string
}

/** Every asset at its true share of the total. */
export function AssetMap({ assets, height = 360 }: { assets: Asset[]; height?: number }) {
  const [ref, { width }] = useSize<HTMLDivElement>()
  const [over, setOver] = useState<string | null>(null)
  const total = assets.reduce((s, a) => s + a.value, 0)
  const tiles = treemap([...assets].sort((a, b) => b.value - a.value), (a) => a.value, width, height)
  return (
    <div ref={ref} className="relative overflow-hidden rounded-xl" style={{ height }} onPointerLeave={() => setOver(null)}>
      {tiles.map(({ item, x, y, w, h }) => {
        const hero = item.name === 'Bitcoin'
        const roomy = w > 96 && h > 48
        return (
          <div
            key={item.name}
            onPointerEnter={() => setOver(item.name)}
            className={`absolute flex flex-col justify-end overflow-hidden rounded-md p-2.5 transition-[filter] sm:p-3 ${over && over !== item.name ? 'brightness-75' : ''} ${hero ? 'shadow-[0_0_24px_4px_rgba(255,177,77,0.75)]' : ''}`}
            style={{ left: x + 1, top: y + 1, width: Math.max(2, w - 2), height: Math.max(2, h - 2), background: hero ? '#ffb14d' : `linear-gradient(160deg, ${item.color}, color-mix(in srgb, ${item.color} 62%, #0c1424))`, zIndex: hero ? 1 : 0 }}
          >
            {roomy && (
              <>
                <span className="text-[13px] leading-tight text-white/90">{item.name}</span>
                <span className="font-(family-name:--font-display) leading-tight font-bold text-white tabular-nums" style={{ fontSize: Math.min(34, Math.max(16, w / 9)) }}>{shortDollars(item.value)}</span>
              </>
            )}
          </div>
        )
      })}
      {over && (() => {
        const t = tiles.find((x) => x.item.name === over)
        if (!t) return null
        const right = t.x + t.w / 2 > width / 2
        return (
          <div className="pointer-events-none absolute z-10 rounded-lg bg-white px-3 py-1.5 text-sm whitespace-nowrap text-[#0c1424] shadow-lg" style={{ top: Math.max(8, Math.min(height - 60, t.y + t.h / 2 - 24)), ...(right ? { right: Math.max(8, width - t.x - t.w / 2) } : { left: t.x + t.w / 2 }) }}>
            <div className="font-semibold">{t.item.name}</div>
            <div className="tabular-nums">{shortDollars(t.item.value)}, {((t.item.value / total) * 100).toFixed(1)}% of all of these</div>
          </div>
        )
      })()}
    </div>
  )
}
