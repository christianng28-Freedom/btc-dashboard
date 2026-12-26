import { PAGE } from '@/components/home/color'

/** What a header picture needs to draw one frame. */
export interface Frame {
  w: number
  h: number
  /** Stacked layout, below the md breakpoint. */
  small: boolean
  now: number
  /** Milliseconds since the picture first appeared. */
  age: number
  /** 0 at the top of the page, 1 once the header has scrolled away. */
  lift: number
  /** Lean towards the pointer. */
  yaw: number
  pitch: number
  /** 1 on arrival, easing to 0 as the picture settles. */
  arrive: number
  /** The reader asked for less movement: draw the settled picture. */
  still: boolean
}

export const easeOut = (t: number) => 1 - (1 - t) ** 3

/**
 * Runs a header's picture: sizes its canvas, leans it with the pointer, lifts it
 * as the page scrolls, and draws only while something moves and it is on screen.
 * `paint` returns true to ask for another frame.
 */
export function runScene(
  box: HTMLElement,
  canvas: HTMLCanvasElement,
  started: { current: number },
  paint: (ctx: CanvasRenderingContext2D, frame: Frame) => boolean,
  resized?: (w: number, h: number, dpr: number) => void,
): (() => void) | undefined {
  const ctx = canvas.getContext('2d')
  const scroller = box.closest('main')
  const host = box.parentElement
  if (!ctx || !scroller || !host) return
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!started.current) started.current = still ? 1 : performance.now()
  const eased = { lift: 0, yaw: 0, pitch: 0 }
  const target = { lift: 0, yaw: 0, pitch: 0 }
  const size = { w: 0, h: 0, small: false }
  let [pending, last, onScreen] = [0, 0, true]

  const draw = (now: number) => {
    pending = 0
    if (!size.w) return
    const pull = still ? 1 : 1 - Math.exp(-Math.max(0, Math.min(64, now - last)) / 120)
    last = now
    const age = now - started.current
    let moving = !still && age < 1700
    for (const k of ['lift', 'yaw', 'pitch'] as const) {
      const gap = target[k] - eased[k]
      eased[k] = Math.abs(gap) < 0.0005 ? target[k] : eased[k] + gap * pull
      if (eased[k] !== target[k]) moving = true
    }
    const arrive = still ? 0 : 1 - easeOut(Math.min(1, age / 1700))
    const more = paint(ctx, { ...size, now, age, ...eased, arrive, still })
    if ((moving || more) && onScreen) request()
  }
  const request = () => {
    if (!pending) pending = requestAnimationFrame(draw)
  }
  const resize = () => {
    const [w, h] = [box.clientWidth, box.clientHeight]
    if (!w || !h) return
    Object.assign(size, { w, h, small: !window.matchMedia('(min-width: 48rem)').matches })
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1))
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    resized?.(w, h, dpr)
    cancelAnimationFrame(pending)
    draw(performance.now())
  }
  resize()
  const observer = new ResizeObserver(() => (size.w !== box.clientWidth || size.h !== box.clientHeight) && resize())
  observer.observe(box)
  const onScroll = () => {
    onScreen = scroller.scrollTop < size.h
    target.lift = still ? 0 : Math.min(1, scroller.scrollTop / (size.h || 1))
    if (onScreen) request()
  }
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || still || !size.w) return
    const r = box.getBoundingClientRect()
    target.yaw = ((e.clientX - r.left) / r.width - 0.5) * -0.09
    target.pitch = ((e.clientY - r.top) / r.height - 0.5) * 0.06
    request()
  }
  const onLeave = () => {
    target.yaw = target.pitch = 0
    request()
  }
  host.addEventListener('pointermove', onMove)
  host.addEventListener('pointerleave', onLeave)
  scroller.addEventListener('scroll', onScroll, { passive: true })
  return () => {
    cancelAnimationFrame(pending)
    observer.disconnect()
    host.removeEventListener('pointermove', onMove)
    host.removeEventListener('pointerleave', onLeave)
    scroller.removeEventListener('scroll', onScroll)
  }
}

/** Melts the foot of a picture into the page below it. */
export function meltFoot(ctx: CanvasRenderingContext2D, w: number, h: number, from: number) {
  const fade = ctx.createLinearGradient(0, from, 0, h)
  fade.addColorStop(0, `${PAGE}00`)
  fade.addColorStop(1, PAGE)
  ctx.fillStyle = fade
  ctx.fillRect(0, from, w, h - from)
}
