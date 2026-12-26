'use client'
import { useEffect, useRef, useState } from 'react'

/** A number that eases from `start` to its value on arrival, and to any later value. */
export function useRise(value: number, start: number, ms = 1800): number {
  const [shown, setShown] = useState(start)
  const latest = useRef(start)
  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const from = latest.current
    const began = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = still ? 1 : Math.min(1, Math.max(0, (now - began) / ms))
      latest.current = from + (value - from) * (1 - (1 - t) ** 3)
      setShown(latest.current)
      if (t < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [value, ms])
  return shown
}
