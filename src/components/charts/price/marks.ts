import type { IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, Logical, SeriesAttachedParameter, Time } from 'lightweight-charts'
import { DOWN, UP } from '../theme'
import type { Cross, Study, Values } from './lines'

/** What the chart library does not draw itself: the band between two averages, its crossings, and the study's labels. */

type Target = Parameters<IPrimitivePaneRenderer['draw']>[0]
type Draw = (ctx: CanvasRenderingContext2D, size: { width: number; height: number }) => void

const view = (zOrder: 'bottom' | 'top', draw: Draw): IPrimitivePaneView => ({
  zOrder: () => zOrder,
  renderer: () => ({ draw: (target: Target) => target.useMediaCoordinateSpace(({ context, mediaSize }) => { context.save(); draw(context, mediaSize); context.restore() }) }),
})

abstract class Mark implements ISeriesPrimitive<Time> {
  protected on: SeriesAttachedParameter<Time> | null = null
  protected abstract views: IPrimitivePaneView[]
  attached(on: SeriesAttachedParameter<Time>) { this.on = on }
  detached() { this.on = null }
  paneViews() { return this.views }
  protected redraw() { this.on?.requestUpdate() }

  /** The candles in view, one more each side, and where they fall. */
  protected frame(count: number) {
    const time = this.on?.chart.timeScale()
    const range = time?.getVisibleLogicalRange()
    if (!time || !range) return null
    const [a, b] = [Math.max(0, Math.floor(range.from) - 1), Math.min(count - 1, Math.ceil(range.to) + 1)]
    const [x0, x1] = [time.logicalToCoordinate(a as Logical), time.logicalToCoordinate((a + 1) as Logical)]
    if (x0 == null || x1 == null || b <= a) return null
    const gap = x1 - x0
    return { a, b, step: Math.max(1, Math.floor(0.7 / gap)), x: (i: number) => x0 + (i - a) * gap }
  }
  protected y(value: number) { return this.on?.series.priceToCoordinate(value) ?? null }
}

const font = (size: number, weight = 400) => `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`

/** Teal while the 50 average is above the 200, orange while it is below. */
export class Cloud extends Mark {
  private fast: Values = []
  private slow: Values = []
  private found: Cross[] = []
  private date: (at: number) => string = () => ''

  set(fast: Values, slow: Values, found: Cross[], date: (at: number) => string) {
    this.fast = fast
    this.slow = slow
    this.found = found
    this.date = date
    this.redraw()
  }

  protected views = [
    view('bottom', (ctx) => {
      const f = this.frame(this.fast.length)
      if (!f) return
      let run: [number, number, number][] = []
      let side = 0
      const fill = () => {
        if (run.length > 1) {
          ctx.beginPath()
          run.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
          for (let i = run.length - 1; i >= 0; i--) ctx.lineTo(run[i][0], run[i][2])
          ctx.closePath()
          ctx.fillStyle = side > 0 ? UP : DOWN
          ctx.globalAlpha = 0.28
          ctx.fill()
        }
        run = []
      }
      for (let i = f.a; ; i = Math.min(f.b, i + f.step)) {
        const [q, s] = [this.fast[i], this.slow[i]]
        if (q === q && s === s) {
          const [yq, ys] = [this.y(q), this.y(s)]
          if (yq == null || ys == null) return
          const now = Math.sign(q - s) || side
          const x = f.x(i)
          if (side && now !== side && run.length) {
            // Both sides meet where the lines cross
            const [px, pq, ps] = run[run.length - 1]
            const t = (ps - pq) / (ps - pq + (yq - ys)) || 0
            const meet: [number, number, number] = [px + (x - px) * t, pq + (yq - pq) * t, pq + (yq - pq) * t]
            run.push(meet)
            fill()
            run.push(meet)
          }
          side = now
          run.push([x, yq, ys])
        }
        if (i >= f.b) break
      }
      fill()
    }),
    view('top', (ctx, { width }) => {
      const f = this.frame(this.fast.length)
      if (!f) return
      ctx.font = font(12)
      ctx.textBaseline = 'middle'
      let edge = width - 4
      // Newest first, so when names run out of room the old ones go
      for (const c of [...this.found].reverse()) {
        if (c.at < f.a || c.at > f.b) continue
        const x = f.x(c.at)
        const y = this.y((this.fast[c.at] + this.slow[c.at]) / 2)
        if (y == null || x < 0 || x > width) continue
        const text = `${c.golden ? 'Golden' : 'Death'} cross, ${this.date(c.at)}`
        const wide = ctx.measureText(text).width + 30
        const left = Math.min(Math.max(4, x - wide / 2), width - wide - 4)
        const named = left + wide <= edge
        if (named) {
          edge = left - 8
          ctx.strokeStyle = 'rgba(255,255,255,0.35)'
          ctx.setLineDash([2, 3])
          ctx.beginPath()
          ctx.moveTo(x, 32)
          ctx.lineTo(x, y - 5)
          ctx.stroke()
          ctx.setLineDash([])
          ctx.fillStyle = 'rgba(12,20,36,0.72)'
          ctx.beginPath()
          ctx.roundRect(left, 8, wide, 24, 12)
          ctx.fill()
          ctx.fillStyle = c.golden ? UP : DOWN
          ctx.beginPath()
          const [tx, s] = [left + 14, c.golden ? 1 : -1]
          ctx.moveTo(tx - 4, 20 + 3 * s)
          ctx.lineTo(tx + 4, 20 + 3 * s)
          ctx.lineTo(tx, 20 - 4 * s)
          ctx.fill()
          ctx.fillStyle = '#fff'
          ctx.fillText(text, left + 22, 20.5)
        }
        ctx.beginPath()
        ctx.arc(x, y, named ? 4.5 : 3, 0, Math.PI * 2)
        ctx.fillStyle = c.golden ? UP : DOWN
        ctx.fill()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = '#0c1424'
        ctx.stroke()
        ctx.lineWidth = 1
      }
    }),
  ]
}

/** The study's name and readings, and colour where a reading is stretched. */
export class StudyLabels extends Mark {
  private at: number | null = null
  constructor(private readonly of: Study) { super() }

  point(at: number | null) {
    if (at === this.at) return
    this.at = at
    this.redraw()
  }

  protected views = [
    view('bottom', (ctx, { width, height }) => {
      const { zone, lines } = this.of
      const f = zone && this.frame(lines[0].values.length)
      if (!zone || !f) return
      const [high, low] = [this.y(zone.high), this.y(zone.low)]
      if (high == null || low == null) return
      ctx.fillStyle = 'rgba(255,255,255,0.045)'
      ctx.fillRect(0, high, width, low - high)
      for (const [level, top, tall, color] of [[high, 0, high, DOWN], [low, low, height - low, UP]] as const) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, top, width, Math.max(0, tall))
        ctx.clip()
        ctx.beginPath()
        let begun = false
        for (let i = f.a; ; i = Math.min(f.b, i + f.step)) {
          const y = lines[0].values[i] === lines[0].values[i] ? this.y(lines[0].values[i]) : null
          if (y != null) {
            if (!begun) ctx.moveTo(f.x(i), level)
            begun = true
            ctx.lineTo(f.x(i), y)
          }
          if (i >= f.b) break
        }
        ctx.lineTo(f.x(f.b), level)
        ctx.fillStyle = color
        ctx.globalAlpha = 0.55
        ctx.fill()
        ctx.restore()
      }
    }),
    view('top', (ctx) => {
      const { title, lines, zone, format } = this.of
      const at = this.at ?? lines[0].values.length - 1
      ctx.textBaseline = 'middle'
      let x = 2
      const write = (text: string, color: string, weight = 400) => {
        ctx.font = font(12, weight)
        ctx.lineWidth = 3
        ctx.strokeStyle = 'rgba(22,34,66,0.85)'
        ctx.strokeText(text, x, 12)
        ctx.fillStyle = color
        ctx.fillText(text, x, 12)
        x += ctx.measureText(text).width + 6
      }
      write(title, 'rgba(255,255,255,0.75)')
      for (const l of lines) {
        const v = l.values[at]
        if (!(v === v)) continue
        x += 6
        ctx.fillStyle = l.color
        ctx.fillRect(x, 10.5, 12, 3)
        x += 18
        if (lines.length > 1) write(l.name, 'rgba(255,255,255,0.75)')
        write(format(v), '#fff', 600)
        if (zone && l === lines[0] && (v >= zone.high || v <= zone.low)) write(v >= zone.high ? '▲ Overbought' : '▼ Oversold', '#fff')
      }
    }),
  ]
}
