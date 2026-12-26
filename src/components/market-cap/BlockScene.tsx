'use client'
import { useEffect, useRef } from 'react'
import { type Camera, project } from '@/components/home/camera'
import { mix, PAGE } from '@/components/home/color'
import { easeOut, meltFoot, runScene } from '@/components/look/scene'
import { tabById } from '@/components/look/tabs'

export interface Block {
  name: string
  value: number
  label: string
  /** The one the page is about: lit up, and always drawn. */
  hero?: boolean
}

const { sky } = tabById('market-cap')
const GLASS = mix(sky.mid, '#8f7cc4', 0.45)

/**
 * The world's assets as cubes on a plain. A cube's volume is its value, so one
 * holding eight times as much stands twice as tall.
 */
export function BlockScene({ blocks }: { blocks: Block[] }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const started = useRef(0)

  useEffect(() => {
    if (!box.current || !canvas.current) return
    const family = getComputedStyle(box.current).fontFamily
    return runScene(box.current, canvas.current, started, (ctx, { w, h, small, age, lift, yaw, pitch, arrive, still }) => {
      const sorted = [...blocks].sort((a, b) => a.value - b.value)
      const shown = small ? sorted.filter((b) => b.hero || b.value > 2e13) : sorted
      const sides = shown.map((b) => Math.cbrt(b.value / 1e12))
      const gap = small ? 0.75 : 0.85
      const total = sides.reduce((a, b) => a + b, 0) + gap * (shown.length - 1)
      const unit = Math.min((w * 0.86) / total, (h * 0.47) / Math.max(...sides))
      const lean = 0.2 + yaw * 1.6 + arrive * 0.25 - lift * 0.15
      const tip = 0.24 + pitch - arrive * 0.08 + lift * 0.25
      const cam: Camera = {
        sinPitch: Math.sin(tip), cosPitch: Math.cos(tip), sinYaw: Math.sin(lean), cosYaw: Math.cos(lean),
        lens: 1500, dist: 1500, cx: w * 0.5, cy: h - (small ? 66 : 52), peak: 0, today: 0, year: 0, depth: 0,
      }

      ctx.clearRect(0, 0, w, h)
      // The plain: a glow at the horizon, falling away towards the page
      const ground = ctx.createLinearGradient(0, h * 0.56, 0, h)
      ground.addColorStop(0, `${mix(sky.horizon, PAGE, 0.62)}00`)
      ground.addColorStop(0.3, mix(sky.horizon, PAGE, 0.78))
      ground.addColorStop(1, PAGE)
      ctx.fillStyle = ground
      ctx.fillRect(0, h * 0.56, w, h * 0.44)

      let left = (-total / 2) * unit
      const cubes = shown.map((b, i) => {
        const side = sides[i] * unit
        const grown = still ? 1 : easeOut(Math.max(0, Math.min(1, (age - i * 70) / 1000)))
        const cube = { ...b, side, tall: Math.max(1, side * grown), x: left, i }
        left += side + gap * unit
        return cube
      })

      const at = (x: number, y: number, z: number) => project(cam, x, y, z)
      const face = (points: Array<[number, number]>, fill: string | CanvasGradient, edge: string) => {
        // Only faces turned towards us
        let turn = 0
        points.forEach(([x, y], k) => {
          const [nx, ny] = points[(k + 1) % points.length]
          turn += x * ny - nx * y
        })
        if (turn <= 0) return
        ctx.beginPath()
        points.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.closePath()
        ctx.fillStyle = fill
        ctx.fill()
        ctx.strokeStyle = edge
        ctx.lineWidth = 1
        ctx.stroke()
      }

      // Furthest first, so nearer cubes cover them
      for (const c of [...cubes].sort((a, b) => (b.x - a.x) * Math.sign(cam.sinYaw || 1))) {
        const [x0, x1, y1, d] = [c.x, c.x + c.side, c.tall, c.side]
        const body = c.hero ? '#f39a2b' : GLASS
        const [a, b] = [at(x0, y1, 0), at(x0, 0, 0)]
        const skin = (top: string, foot: string) => {
          const g = ctx.createLinearGradient(0, Math.min(a[1], b[1] - 1), 0, b[1])
          g.addColorStop(0, top)
          g.addColorStop(1, foot)
          return g
        }
        if (c.hero) {
          const [gx, gy] = at((x0 + x1) / 2, y1 / 2, 0)
          const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(90, c.side * 3.4))
          glow.addColorStop(0, '#ffb14dbb')
          glow.addColorStop(1, '#ffb14d00')
          ctx.fillStyle = glow
          ctx.fillRect(gx - 160, gy - 160, 320, 320)
        }
        // Its reflection on the plain
        const [r0, r1, r2, r3] = [at(x0, 0, 0), at(x1, 0, 0), at(x1, -y1 * 0.42, 0), at(x0, -y1 * 0.42, 0)]
        const mirror = ctx.createLinearGradient(0, r0[1], 0, r3[1])
        mirror.addColorStop(0, `${body}55`)
        mirror.addColorStop(1, `${body}00`)
        face([r0, r1, r2, r3], mirror, '#00000000')

        const line = c.hero ? '#ffe2b0' : `${mix(sky.horizon, '#ffffff', 0.25)}77`
        face([at(x0, y1, d), at(x1, y1, d), at(x1, 0, d), at(x0, 0, d)].reverse(), body, line)
        face([at(x0, y1, d), at(x0, y1, 0), at(x0, 0, 0), at(x0, 0, d)], skin(mix(body, '#ffffff', c.hero ? 0.2 : 0.06), mix(body, PAGE, 0.55)), line)
        face([at(x1, y1, 0), at(x1, y1, d), at(x1, 0, d), at(x1, 0, 0)], skin(mix(body, sky.horizon, 0.35), mix(body, PAGE, 0.5)), line)
        face([at(x0, y1, 0), at(x1, y1, 0), at(x1, 0, 0), at(x0, 0, 0)], skin(mix(body, sky.horizon, c.hero ? 0.35 : 0.22), mix(body, PAGE, c.hero ? 0.15 : 0.62)), line)
        face([at(x0, y1, d), at(x1, y1, d), at(x1, y1, 0), at(x0, y1, 0)], mix(body, '#fff2dc', c.hero ? 0.6 : 0.42), line)
      }

      // Names stand on the big cubes, and on stalks of two heights over the small ones
      ctx.globalAlpha = still ? 1 : Math.max(0, Math.min(1, (age - 700) / 500))
      ctx.textAlign = 'center'
      const names = cubes.map((c) => {
        const [x] = at(c.x + c.side / 2, c.tall, c.side / 2)
        const y = Math.min(at(c.x, c.tall, c.side)[1], at(c.x + c.side, c.tall, c.side)[1], at(c.x, c.tall, 0)[1])
        return { c, x, y }
      })
      names.forEach(({ c, x, y }, k) => {
        const thin = c.side < 92
        const stalk = thin ? 12 + (k % 2) * (small ? 70 : 38) : 0
        const foot = y - 10 - stalk
        if (thin) {
          ctx.strokeStyle = c.hero ? '#ffd9a0' : 'rgba(255,255,255,0.4)'
          ctx.beginPath()
          ctx.moveTo(x, y - 3)
          ctx.lineTo(x, foot + 5)
          ctx.stroke()
        }
        const px = Math.max(34, Math.min(w - 40, x))
        ctx.fillStyle = c.hero ? '#ffffff' : '#ece7f7'
        ctx.font = `400 ${small ? 12 : 13}px ${family}`
        ctx.fillText(c.name, px, foot - 16)
        ctx.fillStyle = '#ffffff'
        ctx.font = `700 ${c.hero ? 15 : 14}px ${family}`
        ctx.fillText(c.label, px, foot)
      })
      ctx.globalAlpha = 1
      ctx.textAlign = 'left'
      meltFoot(ctx, w, h, h - 34)
      return !still && age < 1100 + shown.length * 70
    })
  }, [blocks])

  return (
    <div ref={box} className="absolute inset-0 font-(family-name:--font-display)">
      <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={blocks.map((b) => `${b.name} ${b.label}`).join(', ')} />
    </div>
  )
}
