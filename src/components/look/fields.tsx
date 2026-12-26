'use client'
import { useEffect, useRef, useState } from 'react'

/** The inputs the calculators share. */

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

export function NumberField({
  label,
  value,
  onChange,
  step = 1,
  min = -Infinity,
  max = Infinity,
  digits = 0,
  prefix,
  suffix,
  plain,
  hint,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
  digits?: number
  prefix?: string
  suffix?: string
  /** Without thousands separators, for years. */
  plain?: boolean
  hint?: React.ReactNode
}) {
  // What is being typed. It counts as soon as it is within range, and snaps into range on leaving.
  const [draft, setDraft] = useState<string | null>(null)
  const live = useRef(value)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    live.current = value
  }, [value])
  useEffect(() => () => clearTimeout(timer.current), [])

  const nudge = (way: 1 | -1) => {
    live.current = Number(clamp(live.current + way * step, min, max).toFixed(6))
    onChange(live.current)
  }
  const stop = () => clearTimeout(timer.current)
  const hold = (way: 1 | -1) => {
    setDraft(null)
    nudge(way)
    const again = () => {
      nudge(way)
      timer.current = setTimeout(again, 80)
    }
    timer.current = setTimeout(again, 380)
  }
  const type = (text: string) => {
    setDraft(text)
    const v = parseFloat(text.replace(/,/g, ''))
    if (v >= min && v <= max) onChange(v)
  }
  const leave = () => {
    const v = parseFloat((draft ?? '').replace(/,/g, ''))
    if (Number.isFinite(v)) onChange(clamp(v, min, max))
    setDraft(null)
  }
  const shown = plain ? String(value) : value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })

  return (
    <div>
      <label className="block">
        <span className="text-sm text-white/80">{label}</span>
        <span className="mt-1.5 flex h-11 items-stretch overflow-hidden rounded-lg bg-black/25 ring-1 ring-white/15 transition-shadow focus-within:ring-2 focus-within:ring-white/60">
          <span className="flex min-w-0 flex-1 items-center pl-3">
            {prefix && <span className="mr-0.5 text-white/70">{prefix}</span>}
            <input
              type="text"
              inputMode="decimal"
              value={draft ?? shown}
              onFocus={(e) => {
                setDraft(String(value))
                requestAnimationFrame(() => e.target.select())
              }}
              onChange={(e) => type(e.target.value)}
              onBlur={leave}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                e.preventDefault()
                nudge(e.key === 'ArrowUp' ? 1 : -1)
                setDraft(String(live.current))
              }}
              className="w-full min-w-0 bg-transparent text-lg font-semibold text-white tabular-nums outline-none"
            />
            {suffix && <span className="mx-2 text-white/70">{suffix}</span>}
          </span>
          {([-1, 1] as const).map((way) => (
            <button
              key={way}
              type="button"
              tabIndex={-1}
              aria-label={way > 0 ? `Raise ${label.toLowerCase()}` : `Lower ${label.toLowerCase()}`}
              onPointerDown={(e) => {
                e.preventDefault()
                hold(way)
              }}
              onPointerUp={stop}
              onPointerLeave={stop}
              onPointerCancel={stop}
              className="w-10 border-l border-white/10 text-lg text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              {way > 0 ? '+' : '−'}
            </button>
          ))}
        </span>
      </label>
      {hint && <p className="mt-1.5 text-xs text-white/75">{hint}</p>}
    </div>
  )
}

/** A switch that can be on or off, one of several in a row. */
export function Chip({ on, onClick, color, children }: { on: boolean; onClick: () => void; color?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`inline-flex min-h-8 items-center gap-2 rounded-full px-3.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-white ${on ? 'bg-white/20 font-semibold text-white' : 'bg-black/20 text-white/75 hover:bg-white/10 hover:text-white'}`}
    >
      {color && <span aria-hidden className="size-2.5 rounded-full transition-opacity" style={{ background: color, opacity: on ? 1 : 0.35 }} />}
      {children}
    </button>
  )
}

/** Save text as a file from the browser. */
export function saveFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}
