'use client'
import { useEffect, useRef, useState } from 'react'
import type { CyclePoint, MarketHistory } from '@/app/api/markets/history/route'
import { assetReturns, verdict } from '@/lib/calc/asset-returns'
import type { GrowthInflation, Quadrant } from '@/lib/calc/regime'
import { QUADRANTS } from '@/lib/markets/quadrants'
import { project, smooth, type Camera } from './camera'
import { createClimatePainter, type Climate } from './climate-gl'
import { mix, PAGE, rgb, type Rgb } from './color'
import { Shapes, type Spot } from './gl'
import { monthYear, Note } from './ui'

/**
 * Growth and inflation as four climates on one stretch of ground. The past
 * year flies over it: left to right is inflation, back to front is jobs, and
 * height is time, so the newest month is the highest. Scrolling swings the
 * camera down from overhead.
 */

// Where computeGrowthInflation draws the lines
const INFLATION_LINE = 0.1
const JOBLESS_LINE = 0.2
const DIM = 0.48 // how brightly the other climates glow
const PER_MONTH = 20 // points drawn between two readings, for a smooth path

const TONES: Record<Quadrant, string> = {
  goldilocks: '#1fa37f',
  reflation: '#e39a26',
  deflation: '#3f7fe0',
  stagflation: '#cf3f3a',
}
const CLIMATE = Object.fromEntries(Object.entries(TONES).map(([q, c]) => [q, rgb(c)])) as unknown as Climate
const ORDER: Quadrant[] = ['goldilocks', 'reflation', 'deflation', 'stagflation'] // as the shader takes them

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** A curve through every reading. */
function through(points: Spot[]): Spot[] {
  return points.flatMap((p, i) => {
    const next = points[i + 1]
    if (!next) return [p]
    const [before, after] = [points[i - 1] ?? p, points[i + 2] ?? next]
    return Array.from({ length: PER_MONTH }, (_, k): Spot => {
      const t = k / PER_MONTH
      return [0, 1].map(
        (c) =>
          p[c] +
          0.4 * t * (next[c] - before[c] + t * (2 * before[c] - 5 * p[c] + 4 * next[c] - after[c] + t * (3 * (p[c] - next[c]) + after[c] - before[c]))) +
          0.2 * (3 * t * t - 2 * t * t * t) * (next[c] - p[c]),
      ) as Spot
    })
  })
}

interface Hover {
  point: CyclePoint
  x: number
  y: number
}

const points = (v: number) => `${v > 0.05 ? '+' : v < -0.05 ? '\u2212' : ''}${Math.abs(v).toFixed(1)} pts`

export function ClimateMap({ gi, history }: { gi: GrowthInflation | null; history: MarketHistory | null }) {
  const [picked, setPicked] = useState<Quadrant | null>(null)
  const [hover, setHover] = useState<Hover | null>(null)
  const section = useRef<HTMLElement>(null)
  const land = useRef<HTMLCanvasElement>(null)
  const ink = useRef<HTMLCanvasElement>(null)
  const shown = picked ?? gi?.quadrant ?? null
  const lit = useRef(shown)
  const wake = useRef<(() => void) | null>(null)
  const cycle = history?.cycle

  useEffect(() => {
    lit.current = shown
    wake.current?.()
  }, [shown])

  useEffect(() => {
    const el = ink.current
    const ctx = el?.getContext('2d')
    const box = el?.parentElement
    const scroller = section.current?.closest('main')
    if (!el || !ctx || !box || !scroller || !land.current || !cycle?.length) return
    const painter = createClimatePainter(land.current, CLIMATE)
    if (!painter) return

    // Ground positions from -1 to 1, with the dividing lines at 0
    const reachX = Math.max(0.6, ...cycle.map((p) => Math.abs(p.inflationChange - INFLATION_LINE))) * 1.18
    const reachZ = Math.max(0.4, ...cycle.map((p) => Math.abs(p.unemploymentChange - JOBLESS_LINE))) * 1.3
    const marks = cycle.map((p): Spot => [(p.inflationChange - INFLATION_LINE) / reachX, (JOBLESS_LINE - p.unemploymentChange) / reachZ])
    const path = through(marks)
    const here = marks[marks.length - 1]
    // The light drifts the way the economy has moved over the last three readings
    const then = marks[Math.max(0, marks.length - 4)]
    const [dx, dz] = [here[0] - then[0], here[1] - then[1]]
    const speed = Math.hypot(dx, dz)
    const wind: Spot = speed > 0.01 ? [dx / speed, dz / speed] : [1, 0]

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const display = getComputedStyle(box).fontFamily
    const s = { w: 0, h: 0, dpr: 1, small: false, rx: 0, rz: 0, tall: 0 }
    const target = { fly: 0, drift: 0, yaw: 0, pitch: 0 }
    const at = { ...target }
    const light = ORDER.map(() => DIM)
    let cam: Camera
    let dots: Array<{ x: number; y: number; point: CyclePoint }> = []
    let frame = 0
    let last = 0
    let onScreen = false
    let settled = false
    let odd = false

    const spot = ([gx, gz]: Spot, height: number) => project(cam, gx * s.rx, height, gz * s.rz)

    /** Text laid flat on the ground. */
    const ground = (text: string, gx: number, gz: number, font: string, color: string, align: CanvasTextAlign) => {
      const [x, z] = [gx * s.rx, gz * s.rz]
      const o = project(cam, x, 0, z)
      const right = project(cam, x + 1, 0, z)
      const down = project(cam, x, 0, z - 1)
      ctx.setTransform(...([right[0] - o[0], right[1] - o[1], down[0] - o[0], down[1] - o[1], o[0], o[1]].map((v) => v * s.dpr) as [number, number, number, number, number, number]))
      ctx.font = font
      ctx.fillStyle = color
      ctx.textAlign = align
      ctx.fillText(text, 0, 0)
      ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0)
    }

    const draw = (now: number) => {
      frame = 0
      const pull = still ? 1 : 1 - Math.exp(-clamp(now - last, 0, 64) / 130)
      last = now
      let moving = false
      const ease = (from: number, to: number) => {
        if (Math.abs(to - from) < 0.0006) return to
        moving = true
        return from + (to - from) * pull
      }
      for (const key of ['fly', 'drift', 'yaw', 'pitch'] as const) at[key] = ease(at[key], target[key])
      ORDER.forEach((q, i) => (light[i] = ease(light[i], lit.current === q ? 1 : DIM)))

      // Between scrolls only the light moves, and half the frames are enough for that
      odd = !odd
      const words = moving || !settled
      settled = !moving
      if (words || odd) {
        const t = smooth(at.fly)
        const pitch = lerp(1.3, s.small ? 0.78 : 0.64, t) + at.pitch
        const yaw = lerp(-0.95, s.small ? -0.2 : -0.3, t) + at.drift * 0.35 + at.yaw
        cam = {
          sinPitch: Math.sin(pitch),
          cosPitch: Math.cos(pitch),
          sinYaw: Math.sin(yaw),
          cosYaw: Math.cos(yaw),
          lens: s.rx * 3.6,
          dist: s.rx * lerp(4.4, 3.6, t),
          cx: s.w * (s.small ? 0.5 : 0.35),
          cy: s.h * (s.small ? 0.58 : 0.55),
          peak: 0,
          today: 0,
          year: 0,
          depth: 0,
        }
        const tall = s.tall * t
        const heightAt = (i: number) => tall * (0.1 + (0.9 * i) / (path.length - 1))
        const drawn = Math.max(2, Math.round(path.length * smooth(clamp(at.fly * 1.35 - 0.3, 0, 1))))

        // The past year as a ribbon with light falling from it to the ground
        const air = new Shapes()
        const toneAt = ([gx, gz]: Spot): Rgb => {
          const [kx, kz] = [smooth(clamp(gx * 3 + 0.5, 0, 1)), smooth(clamp(0.5 - gz * 3, 0, 1))]
          return [0, 1, 2].map((c) =>
            lerp(lerp(CLIMATE.goldilocks[c], CLIMATE.reflation[c], kx), lerp(CLIMATE.deflation[c], CLIMATE.stagflation[c], kx), kz),
          ) as Rgb
        }
        for (let i = 1; i < drawn; i++) {
          const age = i / path.length
          const [a, b] = [spot(path[i - 1], heightAt(i - 1)), spot(path[i], heightAt(i))]
          air.curtain(a, b, spot(path[i - 1], 0), spot(path[i], 0), toneAt(path[i]), 0.1 + 0.55 * age * age, 0.02)
        }
        for (let i = 1; i < drawn; i++) {
          const age = i / path.length
          const [a, b] = [spot(path[i - 1], heightAt(i - 1)), spot(path[i], heightAt(i))]
          const tone = toneAt(path[i])
          air.stroke(a, b, 10, tone, 0.2 * age, true)
          // Older months take the colour of the ground they crossed, the newest burn white
          air.stroke(a, b, 1.4 + 2.2 * age, tone.map((c) => lerp(c, 1, 0.35 + 0.65 * age)) as Rgb, 1, true)
        }
        const tip = drawn - 1
        const [top, foot] = [spot(path[tip], heightAt(tip)), spot(path[tip], 0)]
        air.stroke(top, foot, 1.5, [1, 1, 1], 0.7)
        air.glow(top, s.small ? 34 : 52, [1, 0.93, 0.8], 0.6)
        painter.paint(cam, { reach: [s.rx, s.rz], here, wind, light, time: still ? 20 : (now / 1000) % 1000 }, air)

        if (words) {
          ctx.clearRect(0, 0, s.w, s.h)
          ctx.textBaseline = 'middle'
          const size = s.rx * 0.13
          ORDER.forEach((q, i) => {
            const [gx, gz] = [i % 2 ? 0.94 : -0.94, i < 2 ? 0.84 : -0.84]
            ground(QUADRANTS[q].name, gx, gz, `700 ${size}px ${display}`, `rgba(255,255,255,${lerp(0.7, 1, (light[i] - DIM) / (1 - DIM))})`, i % 2 ? 'right' : 'left')
          })
          const edge = `500 ${Math.max(s.rx * 0.052, 12)}px ${display}`
          ground('← Inflation cooling', -0.97, -1.13, edge, '#b3bfd4', 'left')
          ground('Inflation rising →', 0.97, -1.13, edge, '#b3bfd4', 'right')
          if (!s.small) {
            ground('Jobs holding', -1.06, 0.5, edge, '#b3bfd4', 'right')
            ground('Jobs weakening', -1.06, -0.5, edge, '#b3bfd4', 'right')
          }
          dots = marks.flatMap((m, i) => {
            if (i * PER_MONTH > tip) return []
            const [x, y] = spot(m, heightAt(i * PER_MONTH))
            ctx.fillStyle = '#ffffff'
            ctx.beginPath()
            ctx.arc(x, y, i === marks.length - 1 ? 8 : 3, 0, Math.PI * 2)
            ctx.fill()
            return [{ x, y, point: cycle[i] }]
          })
          ctx.shadowColor = PAGE
          ctx.shadowBlur = 8
          ctx.textAlign = 'center'
          const named = (i: number, font: string, lift: number) => {
            if (!dots[i]) return
            ctx.font = `${font} ${display}`
            ctx.fillStyle = '#ffffff'
            ctx.fillText(monthYear(cycle[i].date), dots[i].x, dots[i].y - lift)
          }
          if (t > 0.4) named(0, '500 13px', 14)
          named(marks.length - 1, '700 17px', 24)
          ctx.shadowBlur = 0
        }
      }
      if (moving || (onScreen && !still)) request()
    }
    const request = () => {
      if (!frame && s.w) frame = requestAnimationFrame(draw)
    }
    wake.current = request

    const readScroll = () => {
      const [view, me] = [scroller.getBoundingClientRect(), box.getBoundingClientRect()]
      onScreen = me.bottom > view.top && me.top < view.bottom
      // From first sight to the middle of the window, then on past it
      const travel = (view.bottom - me.top) / ((view.height + me.height) / 2)
      target.fly = still ? 1 : clamp(travel * 1.1 - 0.1, 0, 1)
      target.drift = still ? 0 : clamp(travel - 1, 0, 1)
    }
    const resize = () => {
      s.w = box.clientWidth
      s.h = box.clientHeight
      s.small = !window.matchMedia('(min-width: 64rem)').matches
      s.rx = s.small ? Math.min(s.w * 0.36, s.h * 0.41) : Math.min(s.w * 0.215, s.h * 0.42)
      s.rz = s.rx * 0.84
      s.tall = s.rx * (s.small ? 0.5 : 0.62)
      s.dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1))
      el.width = Math.round(s.w * s.dpr)
      el.height = Math.round(s.h * s.dpr)
      ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0)
      // The ground is soft, so it can be drawn at a lower sharpness than the words
      painter.resize(s.w, s.h, Math.min(s.dpr, 1.25))
      settled = false
      readScroll()
      request()
    }
    resize()
    const observer = new ResizeObserver(() => {
      if (s.w !== box.clientWidth || s.h !== box.clientHeight) resize()
    })
    observer.observe(box)

    const onScroll = () => {
      readScroll()
      setHover(null)
      if (onScreen) request()
    }
    const local = (e: MouseEvent): Spot => {
      const r = box.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top]
    }
    const onMove = (e: PointerEvent) => {
      const [x, y] = local(e)
      if (e.pointerType === 'mouse' && !still) {
        target.yaw = (x / s.w - 0.5) * -0.16
        target.pitch = (y / s.h - 0.5) * 0.1
      }
      const near = dots
        .map((d) => ({ ...d, gap: Math.hypot(d.x - x, d.y - y) }))
        .filter((d) => d.gap < 26)
        .sort((a, b) => a.gap - b.gap)[0]
      setHover(near ? { point: near.point, x: near.x, y: near.y } : null)
      request()
    }
    const onLeave = () => {
      target.yaw = 0
      target.pitch = 0
      setHover(null)
      request()
    }
    /** Which climate is under the pointer: the reverse of project(). */
    const onClick = (e: MouseEvent) => {
      if (!cam) return
      const [x, y] = local(e)
      const [a, b] = [(x - cam.cx) / cam.lens, (cam.cy - y) / cam.lens]
      const away = (b * cam.dist) / (cam.sinPitch - b * cam.cosPitch)
      const side = a * (cam.dist + away * cam.cosPitch)
      const gx = (side * cam.cosYaw + away * cam.sinYaw) / s.rx
      const gz = (away * cam.cosYaw - side * cam.sinYaw) / s.rz
      if (Math.abs(gx) < 1 && Math.abs(gz) < 1) setPicked(ORDER[(gz < 0 ? 2 : 0) + (gx > 0 ? 1 : 0)])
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
      wake.current = null
    }
  }, [cycle])

  const info = shown && QUADRANTS[shown]
  const returns = history ? assetReturns(history) : null
  const widest = returns ? Math.max(1, ...Object.values(returns).map((v) => Math.abs(v ?? 0))) : 1
  const live = gi?.quadrant === shown
  const story = info && returns && live ? verdict(info, returns) : null

  return (
    <section
      ref={section}
      className="relative -mx-2 overflow-hidden transition-colors duration-700 sm:-mx-4 lg:-mx-6"
      style={{ background: `linear-gradient(to bottom, ${PAGE}, ${mix('#14203c', shown ? TONES[shown] : PAGE, 0.06)} 50%, ${PAGE})` }}
    >
      <div className="relative h-[350px] cursor-pointer font-(family-name:--font-display) sm:h-[430px] lg:absolute lg:inset-0 lg:h-auto">
        <canvas ref={land} className="absolute inset-0 size-full" aria-hidden />
        <canvas
          ref={ink}
          className="absolute inset-0 size-full"
          role="img"
          aria-label={`The past year of growth and inflation readings, drawn as a path over four climates${gi ? `, now in ${QUADRANTS[gi.quadrant].name}` : ''}`}
        />
        {hover && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-white px-3 py-2 font-sans text-sm leading-tight whitespace-nowrap text-[#0c1424] shadow-lg"
            style={{ left: hover.x, top: hover.y - 14 }}
          >
            <div className="font-semibold">{monthYear(hover.point.date)}</div>
            <div className="mt-0.5 tabular-nums">Inflation {points(hover.point.inflationChange)}</div>
            <div className="tabular-nums">Unemployment {points(hover.point.unemploymentChange)}</div>
            <div className="mt-0.5 text-xs">over three months</div>
          </div>
        )}
      </div>

      <div className="pointer-events-none relative mx-auto max-w-[1448px] px-2 pb-8 sm:px-4 lg:min-h-[600px] lg:px-6 lg:py-12">
        <div className="pointer-events-auto lg:ml-auto lg:w-[39%]">
          <h2 className="text-sm text-white/80">Where the economy is heading</h2>
          {info && (
            <>
              <p className="mt-1 font-(family-name:--font-display) text-4xl leading-none font-bold tracking-tight text-ink [font-stretch:112%] sm:text-5xl">{info.name}</p>
              <p className="mt-2.5 max-w-prose text-[15px] leading-relaxed text-ink">{info.summary}</p>
            </>
          )}
          <div className="mt-4 flex flex-wrap gap-1" role="group" aria-label="Climate">
            {ORDER.map((q) => (
              <button
                key={q}
                onClick={() => setPicked(q)}
                aria-pressed={shown === q}
                className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-white ${shown === q ? 'bg-white font-semibold text-[#0c1424]' : 'bg-white/10 text-ink hover:bg-white/20'}`}
              >
                <span className="size-2.5 rounded-full" style={{ background: TONES[q] }} aria-hidden />
                {QUADRANTS[q].name}
                {gi?.quadrant === q && <span className="font-normal">now</span>}
              </button>
            ))}
          </div>

          {info && returns && (
            <div className="mt-6">
              <h3 className="text-[15px] font-semibold text-ink">{story ?? `In ${info.name}, these tend to lead, best first. The bars show their past three months.`}</h3>
              <ol className="mt-3 space-y-1.5">
                {info.assets.map((a) => {
                  const v = returns[a.name]
                  return (
                    <li key={a.name} title={a.note} className="grid grid-cols-[5.5rem_minmax(0,1fr)_3.75rem] items-center gap-3 text-sm">
                      <span className="text-ink">{a.name}</span>
                      <span className="relative h-5 overflow-hidden rounded bg-white/[0.07]">
                        <span className="absolute inset-y-0 left-1/2 w-px bg-white/30" />
                        {v != null && (
                          <span
                            className={`absolute inset-y-0 min-w-[2px] transition-[background-color] duration-500 ${v >= 0 ? 'left-1/2 rounded-r' : 'right-1/2 rounded-l'}`}
                            style={{ width: `${(Math.abs(v) / widest) * 48}%`, background: v >= 0 ? '#35d0b8' : '#ff8a5c' }}
                          />
                        )}
                      </span>
                      <span className="text-right font-semibold tabular-nums text-ink">
                        {v == null ? 'no data' : `${v > 0.05 ? '+' : v < -0.05 ? '\u2212' : ''}${Math.abs(v).toFixed(1)}%`}
                      </span>
                    </li>
                  )
                })}
              </ol>
              <Note className="mt-3">
                Listed from what has tended to lead this mix to what has tended to lag. Bars show real returns over the past
                three months, with Treasuries and cash estimated from yields. On the map, light drifts the way the economy has
                been moving. Jobs count as weakening once unemployment is up more than 0.2 points in three months, or the yield
                curve is below −25 bps.
              </Note>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
