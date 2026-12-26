'use client'
import { useEffect, useRef } from 'react'
import { type Camera, cameraAt, cliffEdge, project, type Stage } from '@/components/home/camera'
import { mix, PAGE, rgb } from '@/components/home/color'
import { Shapes } from '@/components/home/gl'
import { createPainter, type RidgeLook } from '@/components/home/ridge-gl'
import { buildRidge, LAST, monthStarts, SAMPLES, scaleRidge, YEARS } from '@/components/home/ridges'
import { easeOut, runScene } from './scene'
import type { TabLook } from './tabs'

/**
 * The home page's landscape at the size of a header, made of one tab's own
 * figures. It rises once, leans with the pointer and lifts as the page scrolls
 * away, and is only redrawn while something moves.
 */

export interface SceneRidge {
  name: string
  /** The latest figure, written at the ridge's end. */
  value: string
  /** Its recent change: teal when up, orange when down. */
  change: number | null
  /** Its own colour, when up or down is not the point. */
  color?: string
  series: Array<[date: string, value: number]>
}

const RISE_MS = 1000
const STAGGER_MS = 60
const tone = ({ change, color }: SceneRidge) => color ?? (!change ? '#b9c6e0' : change > 0 ? '#3fd6c0' : '#ff8f5c')

/** Puts every ridge on one scale of powers, so their heights can be compared. */
function shareScale(ridges: Array<{ smooth: number[]; heights: Float32Array }>) {
  const all = ridges.flatMap((r) => r.smooth.map((v) => Math.log(Math.max(v, 1e-9))))
  const [low, high] = [all.reduce((a, b) => Math.min(a, b), Infinity), all.reduce((a, b) => Math.max(a, b), -Infinity)]
  for (const r of ridges) r.smooth.forEach((v, i) => (r.heights[i] = 0.05 + (0.95 * (Math.log(Math.max(v, 1e-9)) - low)) / (high - low || 1)))
}

export function TabScene({ ridges: input, years, sky, shared }: { ridges: SceneRidge[]; years: number; sky: TabLook['sky']; /** One scale for all, for projections of the same thing. */ shared?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null)
  const land = useRef<HTMLCanvasElement>(null)
  const ink = useRef<HTMLCanvasElement>(null)
  const started = useRef(0)

  useEffect(() => {
    const [box, el] = [wrap.current, ink.current]
    if (!box || !el || !land.current) return
    const painter = createPainter(land.current, SAMPLES, YEARS)
    if (!painter) return
    const ridges = input.filter((r) => r.series.length > 1).map((r) => buildRidge(r, r.series, years))
    const n = ridges.length
    if (shared) shareScale(ridges)
    else ridges.forEach((r) => scaleRidge(r, 0))
    painter.load(ridges)
    const months = n ? monthStarts(ridges[0]) : []
    const family = getComputedStyle(box).fontFamily
    const stop = runScene(box, el, started, (ctx, { w, h, small, age, lift, yaw, pitch, arrive, still }) => {
      const stage: Stage = { w, h, seen: h, small, size: 0.6 }
      const cam: Camera = cameraAt(0, stage, n, { yaw: yaw + arrive * 0.2 - lift * 0.16, pitch: pitch - arrive * 0.1 + lift * 0.3 })
      // Wide enough that the far ridges start off screen
      cam.year = w * 0.66
      const x = (s: number) => cam.today + (s / LAST - 1) * YEARS * cam.year
      const z = (i: number) => ((n > 1 ? i / (n - 1) : 0) - 0.5) * cam.depth

      const behind = new Shapes()
      const far = project(cam, cam.today, 0, cam.depth * 0.52)[1]
      const near = rgb(mix(sky.mid, PAGE, 0.5))
      const page = rgb(PAGE)
      const melt = far + (h - far) * 0.14
      behind.band(w, far, melt, rgb(mix(sky.horizon, PAGE, 0.6)), 0, near, 1)
      behind.band(w, melt, h, near, 1, page, 1)
      const every = years > 3 ? 12 : years > 1.5 ? 3 : 1
      for (const { at, month } of months)
        if (month % every === 0) behind.stroke(project(cam, x(at), 0, -cam.depth * 0.54), project(cam, x(at), 0, cam.depth * 0.54), 1, [0.85, 0.9, 1], 0.09)

      const looks: RidgeLook[] = ridges.map(({ row }, i) => {
        const haze = n > 1 ? i / (n - 1) : 0
        const rise = still ? 1 : easeOut(Math.max(0, Math.min(1, (age - (n - 1 - i) * STAGGER_MS) / RISE_MS)))
        const c = tone(row)
        return {
          z: z(i),
          peak: cam.peak * rise,
          body: rgb(mix(PAGE, mix(sky.mid, sky.horizon, 0.3), haze * 0.55)),
          tone: rgb(c),
          line: rgb(mix(c, sky.horizon, haze * 0.3)),
          lit: 0.42 - 0.12 * haze,
          ribs: years > 3 ? 0 : 0.35,
          glow: 0.34 * (1 - 0.6 * haze),
          spread: 12,
          width: 2.3 - 0.8 * haze,
        }
      })
      const before = new Shapes()
      before.band(w, h - 40, h, page, 0, page, 1)
      painter.paint(cam, looks, behind, before)

      ctx.clearRect(0, 0, w, h)
      if (!n) return false
      ctx.textBaseline = 'middle'
      const settled = still ? 1 : Math.max(0, Math.min(1, (age - RISE_MS) / 500))
      const edge = cliffEdge(stage)
      const column = edge + (small ? 12 : 22)
      ctx.globalAlpha = settled
      const strip = ctx.createRadialGradient(w, h * 0.7, 0, w, h * 0.7, (w - edge) * 1.35)
      strip.addColorStop(0, `${PAGE}c0`)
      strip.addColorStop(1, `${PAGE}00`)
      ctx.fillStyle = strip
      ctx.fillRect(edge - 40, 0, w - edge + 40, h)

      const names = ridges
        .slice(0, small ? 5 : 7)
        .map(({ row }, i) => {
          const [ex, ey] = project(cam, x(LAST), ridges[i].heights[LAST] * looks[i].peak, looks[i].z)
          return { row, ex, ey }
        })
        .sort((a, b) => a.ey - b.ey)
      const gap = small ? 31 : 22
      const ys = names.map((e) => Math.max(18, e.ey))
      for (let k = 1; k < ys.length; k++) ys[k] = Math.max(ys[k], ys[k - 1] + gap)
      for (let k = ys.length - 1, floor = h - 44; k >= 0; k--, floor -= gap) ys[k] = Math.min(ys[k], floor)
      names.forEach(({ row, ex, ey }, k) => {
        const c = tone(row)
        ctx.strokeStyle = mix(c, PAGE, 0.3)
        ctx.beginPath()
        ctx.moveTo(ex, ey)
        ctx.lineTo(column - 5, ys[k])
        ctx.stroke()
        ctx.fillStyle = c
        ctx.beginPath()
        ctx.arc(ex, ey, 3.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.font = `700 14px ${family}`
        ctx.fillText(row.value, column, ys[k] - (small ? 7 : 0), w - column - 4)
        const width = small ? 0 : ctx.measureText(row.value).width + 7
        ctx.fillStyle = '#dfe6f3'
        ctx.font = `400 ${small ? 12 : 13}px ${family}`
        ctx.fillText(row.name, column + width, ys[k] + (small ? 8 : 0), w - column - width - 4)
      })

      ctx.font = `400 12px ${family}`
      ctx.fillStyle = '#b3bfd4'
      ctx.textAlign = 'center'
      let taken = -Infinity
      for (const { at, month, year } of months) {
        if (years > 3 ? month : month % 3) continue
        const [px, py] = project(cam, x(at), 0, z(0))
        if (px < 24 || px > edge - 50 || px < taken + 52) continue
        taken = px
        ctx.fillText(month ? new Date(Date.UTC(2000, month)).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) : String(year), px, Math.min(h - 10, py + 18))
      }
      ctx.textAlign = 'left'
      ctx.globalAlpha = 1
      return !still && age < RISE_MS + n * STAGGER_MS + 700
    }, painter.resize)
    return () => {
      stop?.()
      painter.dispose()
    }
  }, [input, years, sky, shared])

  return (
    <div ref={wrap} className="absolute inset-0 font-(family-name:--font-display)">
      <canvas ref={land} className="absolute inset-0 size-full" aria-hidden />
      <canvas ref={ink} className="absolute inset-0 size-full" role="img" aria-label={input.map((r) => `${r.name} ${r.value}`).join(', ')} />
    </div>
  )
}
