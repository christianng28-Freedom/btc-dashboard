'use client'
import { useEffect, useRef } from 'react'
import { mix, PAGE } from '@/components/home/color'
import { easeOut, meltFoot, runScene } from '@/components/look/scene'
import { tabById } from '@/components/look/tabs'
import { type Country, DOTS, type Land, STANCES, stanceOf } from './world'

const { sky } = tabById('regulation')
/** Countries named on the globe as they come round. */
const NAMED = ['United States', 'El Salvador', 'Brazil', 'United Kingdom', 'China', 'Japan', 'India', 'Australia', 'Nigeria', 'Algeria', 'Russia', 'South Africa', 'United Arab Emirates', 'Hong Kong']
const RAD = Math.PI / 180

const onSphere = ([lon, lat]: [number, number]) => {
  const flat = Math.cos(lat * RAD)
  return [flat * Math.sin(lon * RAD), Math.sin(lat * RAD), flat * Math.cos(lon * RAD)] as const
}

type Direction = [number, number, number]

/** The middle of an outline, as a direction from the centre of the globe. */
function middleOf(ring: ReadonlyArray<readonly [number, number, number]>): Direction {
  const sum = ring.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0])
  const long = Math.hypot(...sum) || 1
  return [sum[0] / long, sum[1] / long, sum[2] / long]
}

/** An outline as one flat list of x, y, z, with what it takes to tell when all of it is behind the globe. */
function outline(ring: Array<[number, number]>) {
  const points = ring.map(onSphere)
  const middle = middleOf(points)
  const reach = Math.min(...points.map((p) => p[0] * middle[0] + p[1] * middle[1] + p[2] * middle[2]))
  return { at: new Float64Array(points.flat()), middle, hidden: reach > 0 ? -Math.sqrt(1 - Math.min(1, reach) ** 2) : -2 }
}

/** The world turning slowly, each country in the colour of its rules on Bitcoin. */
export function GlobeScene({ lands, countries }: { lands: Land[]; countries: Country[] }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const started = useRef(0)

  useEffect(() => {
    if (!box.current || !canvas.current) return
    const family = getComputedStyle(box.current).fontFamily
    const known = new Map(countries.map((c) => [c.numericCode, c]))
    const layers = [
      ...STANCES.map(({ tier, color }) => ({ color, rings: lands.filter((l) => known.get(l.id)?.tier === tier) })),
      { color: '#2f5d66', rings: lands.filter((l) => !known.has(l.id)) },
    ].map((l) => ({ color: l.color, rings: l.rings.flatMap((land) => land.rings.map(outline)) }))
    // Where the points of the outline being drawn land, reused for every one
    const seen = new Float64Array(Math.max(0, ...layers.flatMap((l) => l.rings.map((ring) => ring.at.length))))
    const labels = countries
      .filter((c) => NAMED.includes(c.name))
      .map((c) => {
        const land = lands.find((l) => l.id === c.numericCode)
        const largest = land?.rings.reduce((a, b) => (b.length > a.length ? b : a)).map(onSphere) ?? [onSphere(DOTS[c.numericCode])]
        return { c, at: middleOf(largest), color: stanceOf(c.tier).color }
      })

    return runScene(box.current, canvas.current, started, (ctx, { w, h, small, age, lift, yaw, pitch, arrive, still }) => {
      const r = small ? w * 0.56 : Math.min(h * 0.86, w * 0.36)
      const [cx, cy] = small ? [w * 0.5, h - 8 + r * 0.32] : [w - r * 0.94, h * 0.62 + r * (w < 900 ? 0.64 : 0.42)]
      const spin = (still ? 0 : age * 0.00005) + arrive * 1.6 - yaw * 4 + lift * 0.7 + 1.25
      const tilt = 0.42 + pitch * 2 - lift * 0.35
      const [ss, cs, st, ct] = [Math.sin(spin), Math.cos(spin), Math.sin(tilt), Math.cos(tilt)]
      const turn = (p: readonly [number, number, number]) => {
        const x = p[0] * cs + p[2] * ss
        const z0 = p[2] * cs - p[0] * ss
        return [x, p[1] * ct - z0 * st, p[1] * st + z0 * ct] as const
      }

      ctx.clearRect(0, 0, w, h)
      ctx.globalAlpha = still ? 1 : easeOut(Math.min(1, age / 900))
      // Air glowing round the edge
      const air = ctx.createRadialGradient(cx, cy, r * 0.94, cx, cy, r * 1.22)
      air.addColorStop(0, `${sky.horizon}aa`)
      air.addColorStop(0.18, `${sky.horizon}44`)
      air.addColorStop(1, `${sky.horizon}00`)
      ctx.fillStyle = air
      ctx.fillRect(cx - r * 1.25, cy - r * 1.25, r * 2.5, r * 2.5)
      // The sea, lit from the upper left
      const sea = ctx.createRadialGradient(cx - r * 0.45, cy - r * 0.55, r * 0.1, cx, cy, r)
      sea.addColorStop(0, '#1f6570')
      sea.addColorStop(0.6, '#0f3646')
      sea.addColorStop(1, '#0a1e30')
      ctx.fillStyle = sea
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fill()

      ctx.lineWidth = 0.7
      ctx.strokeStyle = '#0b2433'
      ctx.lineJoin = 'round'
      for (const { rings, color } of layers) {
        ctx.beginPath()
        // This runs for some 10,000 points a frame, so it makes no objects on the way
        for (const { at, middle, hidden } of rings) {
          if (turn(middle)[2] < hidden) continue
          let front = false
          for (let i = 0; i < at.length; i += 3) {
            const x = at[i] * cs + at[i + 2] * ss
            const back = at[i + 2] * cs - at[i] * ss
            const y = at[i + 1] * ct - back * st
            const z = at[i + 1] * st + back * ct
            if (z > 0) front = true
            // Points over the horizon slide to the edge, so the shape closes along it
            const k = z > 0 ? r : r / (Math.sqrt(x * x + y * y) || 1)
            seen[i] = cx + x * k
            seen[i + 1] = cy - y * k
          }
          if (!front) continue
          // An outline ends on the point it starts from. closePath would measure everything drawn so far, each time
          ctx.moveTo(seen[0], seen[1])
          for (let i = 3; i < at.length; i += 3) ctx.lineTo(seen[i], seen[i + 1])
        }
        ctx.fillStyle = color
        ctx.fill()
        ctx.stroke()
      }
      // Shade away from the light
      const shade = ctx.createRadialGradient(cx - r * 0.5, cy - r * 0.6, r * 0.35, cx - r * 0.1, cy - r * 0.1, r * 1.32)
      shade.addColorStop(0, 'rgba(255,255,255,0.12)')
      shade.addColorStop(0.4, 'rgba(8,20,36,0)')
      shade.addColorStop(1, 'rgba(8,16,32,0.86)')
      ctx.fillStyle = shade
      ctx.beginPath()
      ctx.arc(cx, cy, r + 0.5, 0, Math.PI * 2)
      ctx.fill()

      const settled = ctx.globalAlpha
      ctx.textBaseline = 'middle'
      const taken: number[][] = []
      for (const { c, at, color } of labels) {
        const [x, y, z] = turn(at)
        const [px, py] = [cx + x * r, cy - y * r]
        const show = Math.max(0, Math.min(1, (z - 0.42) / 0.2))
        if (!show || py > h - 46) continue
        ctx.font = `600 ${small ? 12 : 13}px ${family}`
        const wide = ctx.measureText(c.name).width
        if (taken.some(([a, b, n]) => Math.abs(b - py) < 18 && px < a + n && a < px + wide + 14)) continue
        taken.push([px, py, wide + 14])
        ctx.globalAlpha = show * settled
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.arc(px, py, 4.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(px, py, 2.6, 0, Math.PI * 2)
        ctx.fill()
        ctx.lineWidth = 3.5
        ctx.strokeStyle = 'rgba(8,22,34,0.75)'
        ctx.strokeText(c.name, px + 9, py)
        ctx.fillStyle = '#ffffff'
        ctx.fillText(c.name, px + 9, py)
      }
      ctx.globalAlpha = 1
      meltFoot(ctx, w, h, h - 70)
      return !still
    })
  }, [lands, countries])

  return (
    <div ref={box} className="absolute inset-0 font-(family-name:--font-display)" style={{ background: `radial-gradient(120% 90% at 78% 100%, ${mix(sky.horizon, PAGE, 0.55)}66, transparent 70%)` }}>
      <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label="A globe with each country coloured by its rules on Bitcoin. The same colours are listed by country below." />
    </div>
  )
}
