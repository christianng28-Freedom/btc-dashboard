'use client'
import { useEffect, useRef, useState } from 'react'
import type { Series } from '@/app/api/markets/history/route'
import { formatLevel, formatMoveSize, type InstrumentId } from '@/lib/markets/instruments'
import { cameraAt, cliffEdge, project, smooth, type Stage } from './camera'
import { lineTone, mix, PAGE, rgb, strength, type Sky } from './color'
import type { MarketRow } from './MovesTable'
import { shortName } from './names'
import { Shapes } from './gl'
import { createPainter, type RidgeLook } from './ridge-gl'
import { buildRidge, LAST, monthStarts, SAMPLES, scaleRidge, scatter, YEARS } from './ridges'
import { shortDate } from './ui'

/**
 * Every market's past two years as a mountain ridge, most unusual week in
 * front. Height is the position in the range of the stretch on screen; the
 * right-hand cliff is the latest price. Scrolling through the pinned scene
 * flies the camera overhead. The ridges are drawn on the graphics chip and the
 * names on a plain canvas above, and only when something moves.
 */

const RISE_MS = 1100
const STAGGER_MS = 35
const ARRIVE_MS = 2000
const MOTES = 170

interface Hover {
  id: InstrumentId
  x: number
  y: number
  date: string
  value: number
}

const easeOut = (t: number) => 1 - (1 - t) ** 3
const ramp = (v: number, from: number, to: number) => smooth(Math.max(0, Math.min(1, (v - from) / (to - from))))
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']

export function Landscape({
  rows,
  history,
  sky,
  selected,
  onSelect,
}: {
  rows: MarketRow[]
  history: Partial<Record<InstrumentId, Series>>
  sky: Sky
  selected: InstrumentId | null
  onSelect: (id: InstrumentId) => void
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const land = useRef<HTMLCanvasElement>(null)
  const ink = useRef<HTMLCanvasElement>(null)
  const redraw = useRef<(() => void) | null>(null)
  const view = useRef({
    // Each eased value chases its target, which is what makes the motion feel weighted
    progress: -1,
    yaw: 0,
    pitch: 0,
    target: { progress: 0, yaw: 0, pitch: 0 },
    hover: null as InstrumentId | null,
    hoverAt: 0,
    selected,
    startedAt: 0,
    lastFrame: 0,
  })
  const [hover, setHover] = useState<Hover | null>(null)
  const [restarts, setRestarts] = useState(0)

  // A sleeping laptop can lose the graphics chip's memory. Ask for it back and start again.
  useEffect(() => {
    const el = land.current
    const keep = (e: Event) => e.preventDefault()
    const again = () => setRestarts((n) => n + 1)
    el?.addEventListener('webglcontextlost', keep)
    el?.addEventListener('webglcontextrestored', again)
    return () => {
      el?.removeEventListener('webglcontextlost', keep)
      el?.removeEventListener('webglcontextrestored', again)
    }
  }, [])

  useEffect(() => {
    view.current.selected = selected
    redraw.current?.()
  }, [selected])

  useEffect(() => {
    const el = ink.current
    const box = wrap.current
    const ctx = el?.getContext('2d')
    const pinned = box?.closest<HTMLElement>('[data-pinned]')
    const scene = pinned?.parentElement
    const scroller = box?.closest('main')
    if (!el || !land.current || !box || !ctx || !pinned || !scene || !scroller) return
    const painter = createPainter(land.current, SAMPLES, YEARS)
    // No graphics chip to draw with: Hero drops the flight and keeps the words
    scene.toggleAttribute('data-flat', !painter)
    if (!painter) return

    const ridges = rows
      .filter((r) => (history[r.inst.id as InstrumentId]?.length ?? 0) > 1)
      .sort((a, b) => (b.moves.timesUsual ?? 0) - (a.moves.timesUsual ?? 0))
      .map((r) => buildRidge(r, history[r.inst.id as InstrumentId]!))
    const n = ridges.length
    const motes = scatter(MOTES)
    const months = n ? monthStarts(ridges[0]) : []
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const v = view.current
    if (!v.startedAt) v.startedAt = still ? 1 : performance.now()
    const family = getComputedStyle(box).fontFamily
    const stage: Stage = { w: 0, h: 0, seen: 0, small: false }
    let frame = 0

    const depthOf = (i: number) => (n > 1 ? i / (n - 1) : 0) // 0 front, 1 back
    // The last frame drawn, which is what the pointer is pointing at
    let cam = cameraAt(0, stage, n)
    let looks: RidgeLook[] = []
    const timeToX = (s: number, c = cam) => c.today + (s / LAST - 1) * YEARS * c.year
    const lineAt = (i: number, s: number) => project(cam, timeToX(s), ridges[i].heights[s] * looks[i].peak, looks[i].z)
    const footAt = (i: number, s: number) => project(cam, timeToX(s), 0, looks[i].z)

    /** Move the eased values towards their targets. True while still on the way. */
    const chase = (now: number) => {
      const dt = Math.max(0, Math.min(64, now - v.lastFrame)) // a frame's clock can lag behind a resize
      v.lastFrame = now
      const pull = still ? 1 : 1 - Math.exp(-dt / 110)
      let busy = false
      for (const key of ['progress', 'yaw', 'pitch'] as const) {
        const gap = v.target[key] - v[key]
        if (Math.abs(gap) < 0.0004) v[key] = v.target[key]
        else {
          v[key] += gap * pull
          busy = true
        }
      }
      return busy
    }

    const draw = (now: number) => {
      frame = 0
      let moving = chase(now)
      const { w, h, small } = stage
      const arrive = still ? 0 : 1 - easeOut(Math.min(1, (now - v.startedAt) / ARRIVE_MS))
      if (arrive > 0) moving = true
      const flown = smooth(v.progress)
      cam = cameraAt(v.progress, stage, n, { yaw: v.yaw + arrive * 0.22, pitch: v.pitch - arrive * 0.12 })
      pinned.style.setProperty('--flown', v.progress.toFixed(4))
      ctx.clearRect(0, 0, w, h)
      const active = v.hover ?? v.selected

      // The plain the ridges stand on, melting into the sky behind them, with the months ruled across it
      const behind = new Shapes()
      const far = project(cam, cam.today, 0, cam.depth * (0.52 + 3.5 * flown))[1]
      const near = rgb(mix(sky.mid, PAGE, 0.45 + 0.25 * flown))
      const page = rgb(PAGE)
      const melt = far + (h - far) * 0.12
      behind.band(w, far, melt, rgb(mix(sky.horizon, PAGE, 0.6)), 0, near, 1)
      behind.band(w, melt, h, near, 1, page, 1)
      for (const { at } of months) {
        const x = timeToX(at)
        behind.stroke(project(cam, x, 0, -cam.depth * 0.54), project(cam, x, 0, cam.depth * 0.54), 1, [0.78, 0.85, 0.96], 0.07 + 0.09 * flown)
      }

      // Lights in the air, drawn as streaks while the camera moves, gone before the names arrive
      const air = 1 - ramp(v.progress, 0.55, 0.85)
      if (air > 0)
        for (const m of small ? motes.slice(0, MOTES / 2) : motes) {
          const [x, y] = project(cam, m.x * w, m.y * stage.seen, m.z * cam.depth)
          const [fromX, fromY] = m.last ?? [x, y]
          const trail = Math.min(1, 46 / (Math.hypot(x - fromX, y - fromY) || 1))
          behind.stroke([x - (x - fromX) * trail, y - (y - fromY) * trail], [x, y], m.size, [0.89, 0.92, 0.98], 0.42 * air)
          m.last = [x, y]
        }

      looks = ridges.map(({ row }, i) => {
        const d = depthOf(i)
        const t = still ? 1 : Math.min(1, Math.max(0, (now - v.startedAt - (n - 1 - i) * STAGGER_MS) / RISE_MS))
        if (t < 1) moving = true
        const on = active === row.inst.id
        const power = strength(row.moves.timesUsual)
        const tone = lineTone(row.moves.weekSize, row.moves.timesUsual)
        const haze = d * (1 - 0.8 * flown)
        return {
          z: (d - 0.5) * cam.depth,
          peak: cam.peak * easeOut(t),
          body: rgb(mix(PAGE, mix(sky.mid, sky.horizon, 0.35), haze * 0.6 + 0.1 * flown)),
          tone: rgb(tone),
          line: rgb(on ? '#ffffff' : mix(tone, sky.horizon, haze * 0.35)),
          lit: on ? 0.6 : 0.2 + 0.32 * power,
          ribs: 0.4 * (1 - flown),
          // The more unusual the week, the stronger the glow
          glow: on ? 0.5 : power > 0.4 ? 0.42 * power * (1 - 0.5 * haze) : 0,
          spread: (small ? 9 : 15) * (1 - 0.4 * flown),
          width: on ? 2.5 : 2.1 - 0.9 * haze,
        }
      })

      // Melt the front ridge into the page below
      const before = new Shapes()
      before.band(w, h - 56, h, page, 0, page, 1)
      painter.paint(cam, looks, behind, before)
      ctx.textBaseline = 'middle'

      // Time axis along the foot of the front ridge
      if (n) {
        const [endX, endY] = footAt(0, LAST)
        const line = (y: number) => Math.min(h - 12, y + 20)
        ctx.font = `400 12px ${family}`
        ctx.fillStyle = '#b3bfd4'
        ctx.textAlign = 'center'
        let taken = -Infinity
        for (const { at, month, year } of months) {
          const [x, y] = footAt(0, at)
          if (month % (small ? 3 : 2) || x < 24 || x > endX - 40 || x < taken + 52) continue
          taken = x
          ctx.fillText(month ? MONTHS[month] : `Jan ${year}`, x, line(y))
        }
        ctx.fillText('Today', endX, line(endY))
        ctx.textAlign = 'left'
      }

      const settled = still ? 1 : Math.min(1, Math.max(0, (now - v.startedAt - RISE_MS) / 500))
      if (settled < 1) moving = true
      const fadeNear = settled * (1 - ramp(v.progress, 0.02, 0.2))
      const fadeAll = ramp(v.progress, 0.74, 0.94)
      if (fadeNear > 0) nameFront(fadeNear, far)
      if (fadeAll > 0) nameAll(fadeAll)
      ctx.globalAlpha = 1

      const held = ridges.findIndex((r) => r.row.inst.id === v.hover)
      if (held >= 0) dot(...lineAt(held, v.hoverAt), '#ffffff', 5)
      if (moving) request()
    }

    const moveText = ({ inst, moves }: MarketRow) => (moves.weekSize == null ? '' : formatMoveSize(inst, moves.weekSize))
    const dot = (x: number, y: number, color: string, size: number) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(x, y, size, 0, Math.PI * 2)
      ctx.fill()
    }
    const toneOf = (row: MarketRow) =>
      (v.hover ?? v.selected) === row.inst.id ? '#ffffff' : lineTone(row.moves.weekSize, row.moves.timesUsual)

    /** At rest: name the front ridges in a column beside the cliff edge, on a darker strip. */
    const nameFront = (opacity: number, horizon: number) => {
      const { w, h, small } = stage
      const edge = cliffEdge(stage)
      const foot = small ? 58 : 108 // room for the axis and, on wide screens, the caption
      const column = edge + (small ? 14 : 22)
      const room = w - column - 6
      ctx.globalAlpha = opacity
      const strip = ctx.createRadialGradient(w, (horizon + h) / 2, 0, w, (horizon + h) / 2, (w - edge) * 1.3)
      strip.addColorStop(0, `${PAGE}b0`)
      strip.addColorStop(1, `${PAGE}00`)
      ctx.fillStyle = strip
      ctx.fillRect(edge, 0, w - edge, h)
      const named = ridges
        .slice(0, small ? 4 : 8)
        .map(({ row }, i) => {
          const [x, y] = lineAt(i, LAST)
          return { row, x, y, color: toneOf(row) }
        })
        .sort((a, b) => a.y - b.y)
      const gap = small ? 33 : 21
      const ys = named.map((e) => Math.max(horizon - 30, Math.min(e.y, h - foot - 8)))
      for (let k = 1; k < ys.length; k++) ys[k] = Math.max(ys[k], ys[k - 1] + gap)
      for (let k = ys.length - 1, floor = h - foot; k >= 0; k--, floor -= gap) ys[k] = Math.min(ys[k], floor)
      named.forEach(({ row, x, y, color }, k) => {
        ctx.strokeStyle = mix(color, PAGE, 0.35)
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(column - 5, ys[k])
        ctx.stroke()
        dot(x, y, color, 3.5)
        const move = moveText(row)
        ctx.font = `700 14px ${family}`
        ctx.fillStyle = '#ffffff'
        ctx.fillText(move, column, ys[k], room)
        const width = ctx.measureText(move).width
        ctx.font = `400 ${small ? 12 : 13}px ${family}`
        ctx.fillStyle = '#e3e9f4'
        // On a phone the name goes under the move, where there is room for it
        if (small) ctx.fillText(shortName(row.inst), column, ys[k] + 15, room)
        else ctx.fillText(row.inst.name.replace(/ \(.*/, ''), column + width + 7, ys[k], room - width - 7)
      })
    }

    /** From above: every market named at the end of its own row. */
    const nameAll = (opacity: number) => {
      ctx.globalAlpha = opacity
      const ends = ridges.map((_, i) => lineAt(i, LAST))
      const x = Math.max(...ends.map(([right]) => right))
      const room = stage.w - x - 18
      // In a short window there is only height to name every second or third row; pointing names the rest
      const gap = (footAt(0, LAST)[1] - footAt(n - 1, LAST)[1]) / Math.max(1, n - 1)
      const every = Math.max(1, Math.ceil(13 / Math.max(1, gap)))
      ridges.forEach(({ row }, i) => {
        const y = footAt(i, LAST)[1] - 5
        dot(...ends[i], toneOf(row), 3)
        if (i % every) return
        ctx.font = `700 13px ${family}`
        const move = moveText(row)
        const width = room > 150 ? 58 : 0
        ctx.fillStyle = '#ffffff'
        if (width) ctx.fillText(move, x + 12, y)
        ctx.font = `400 ${width ? 13 : 12}px ${family}`
        ctx.fillStyle = '#e3e9f4'
        ctx.fillText(shortName(row.inst), x + 12 + width, y, room - width)
      })
    }

    const request = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    redraw.current = request

    /** How far through the pinned stretch the reader has scrolled, 0 to 1. */
    const readScroll = () => {
      const spare = scene.offsetHeight - pinned.offsetHeight
      const gone = pinned.getBoundingClientRect().top - scene.getBoundingClientRect().top
      return spare > 1 ? Math.max(0, Math.min(1, gone / spare)) : 0
    }

    // Scale each ridge to the stretch of it on screen at the start or the end of the flight
    const scaleRidges = () => {
      const cams = [cameraAt(0, stage, n), cameraAt(1, stage, n)]
      ridges.forEach((r, i) => {
        const shown = (s: number) => cams.some((c) => project(c, timeToX(s, c), 0, (depthOf(i) - 0.5) * c.depth)[0] > 0)
        let from = SAMPLES - 20
        while (from > 0 && shown(from)) from -= 5
        scaleRidge(r, Math.max(0, from))
      })
      painter.load(ridges)
    }

    const resize = () => {
      const w = box.clientWidth
      const h = box.clientHeight
      const seen = Math.min(h, scroller.clientHeight)
      Object.assign(stage, { w, h, seen, small: !window.matchMedia('(min-width: 48rem)').matches })
      // Taller than the screen: scroll to the foot of the scene first, then pin it there
      pinned.style.top = `${scroller.clientHeight - h - parseFloat(getComputedStyle(scroller).paddingTop)}px`
      pinned.style.setProperty('--seen', `${seen}px`)
      // Sharp on high-density screens, within a budget that keeps large windows smooth
      const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4_000_000 / (w * h || 1))))
      el.width = Math.round(w * dpr)
      el.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      painter.resize(w, h, dpr)
      scaleRidges()
      v.target.progress = readScroll()
      if (v.progress < 0) v.progress = v.target.progress
      cancelAnimationFrame(frame)
      draw(performance.now())
    }
    // Before anything listens to the pointer, which needs a size and a drawn frame to aim at
    resize()
    const observer = new ResizeObserver(() => {
      const same = stage.w === box.clientWidth && stage.h === box.clientHeight && stage.seen === Math.min(stage.h, scroller.clientHeight)
      if (!same) resize()
    })
    observer.observe(box)
    observer.observe(scroller)

    /** The frontmost ridge whose visible face is under the pointer. */
    const pick = (x: number, y: number): { hit: Hover; at: number } | null => {
      for (let i = 0; i < n; i++) {
        if (x > lineAt(i, LAST)[0] || x < lineAt(i, 0)[0]) continue
        let [a, b] = [0, LAST]
        while (b - a > 1) {
          const mid = (a + b) >> 1
          if (lineAt(i, mid)[0] < x) a = mid
          else b = mid
        }
        const at = x - lineAt(i, a)[0] < lineAt(i, b)[0] - x ? a : b
        const [px, py] = lineAt(i, at)
        const { row, dates, values } = ridges[i]
        if (y >= py - 6 && y <= footAt(i, at)[1] + 3)
          return { at, hit: { id: row.inst.id as InstrumentId, x: px, y: py, date: dates[at], value: values[at] } }
      }
      return null
    }
    const local = (e: PointerEvent | MouseEvent) => {
      const r = box.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top] as const
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !stage.w) return
      const [x, y] = local(e)
      if (!still) {
        v.target.yaw = (x / stage.w - 0.5) * -0.07
        v.target.pitch = (y / stage.h - 0.5) * 0.05
      }
      const found = pick(x, y)
      v.hover = found?.hit.id ?? null
      if (found) v.hoverAt = found.at
      setHover(found?.hit ?? null)
      request()
    }
    const letGo = () => {
      v.hover = null
      setHover(null)
    }
    const onLeave = () => {
      letGo()
      v.target.yaw = 0
      v.target.pitch = 0
      request()
    }
    const onClick = (e: MouseEvent) => {
      const found = pick(...local(e))
      if (found) onSelect(found.hit.id)
    }
    const onScroll = () => {
      const next = readScroll()
      if (next === v.target.progress) return
      v.target.progress = next
      letGo()
      request()
    }
    box.addEventListener('pointermove', onMove)
    box.addEventListener('pointerleave', onLeave)
    box.addEventListener('click', onClick)
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      painter.dispose()
      box.removeEventListener('pointermove', onMove)
      box.removeEventListener('pointerleave', onLeave)
      box.removeEventListener('click', onClick)
      scroller.removeEventListener('scroll', onScroll)
      redraw.current = null
    }
  }, [rows, history, sky, onSelect, restarts])

  const row = hover && rows.find((r) => r.inst.id === hover.id)
  return (
    <div ref={wrap} className={`absolute inset-0 font-(family-name:--font-display) ${hover ? 'cursor-pointer' : ''}`}>
      <canvas ref={land} className="absolute inset-0 size-full" aria-hidden />
      <canvas
        ref={ink}
        className="absolute inset-0 size-full"
        role="img"
        aria-label="Each market's past two years drawn as a mountain ridge, with this week's most unusual moves in front. The same figures are in the table under What moved this week."
      />
      {hover && row && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-white px-3 py-2 text-sm leading-tight whitespace-nowrap text-[#0c1424] shadow-lg"
          style={{ left: `clamp(6rem, ${hover.x}px, calc(100% - 6rem))`, top: hover.y - 14 }}
        >
          <div className="font-semibold">{row.inst.name}</div>
          <div className="mt-0.5 tabular-nums">
            {formatLevel(row.inst, hover.value)} on {shortDate(hover.date)}
          </div>
        </div>
      )}
    </div>
  )
}
