'use client'
import { useEffect, useRef, useState } from 'react'
import { mix } from '@/components/home/color'
import { Segmented } from '@/components/home/ui'
import type { TabLook } from './tabs'
import type { Span, SpanControl } from './useSpan'

/** The date range every chart on the tab follows: buttons where they fit, a menu where they do not. */
function SpanPicker({ options, value, onChange }: SpanControl) {
  return (
    <>
      <div className="hidden @4xl:block"><Segmented label="Dates shown on every chart" options={options} value={value} onChange={onChange} /></div>
      <label className="relative @4xl:hidden">
        <span className="sr-only">Dates shown on every chart</span>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as Span)}
          className="h-9 appearance-none rounded-lg bg-ink pr-7 pl-3 text-sm font-semibold text-page focus-visible:outline-2 focus-visible:outline-white"
        >
          {options.map((o) => <option key={o}>{o}</option>)}
        </select>
        <svg viewBox="0 0 10 6" aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 w-2.5 -translate-y-1/2 text-page"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
      </label>
    </>
  )
}

/**
 * The bar under every header. It stays in view, 4px from the top once the page's
 * own padding is taken off, names the section being read,
 * jumps to the others and holds the date range.
 */
export function SectionBar({ names, sky, span }: { names: string[]; sky: TabLook['sky']; span?: SpanControl }) {
  const [active, setActive] = useState(0)
  const bar = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLElement>(null)
  /** The sections of this tab, in the order of the names. */
  const sections = () => bar.current?.parentElement?.querySelectorAll<HTMLElement>('[data-section]') ?? []

  useEffect(() => {
    const page = bar.current?.closest('main')
    if (!page) return
    const mark = () => {
      const line = page.getBoundingClientRect().top + 150
      let at = 0
      const all = sections()
      all.forEach((s, i) => {
        if (s.getBoundingClientRect().top <= line) at = i
      })
      // A short last section never reaches the top
      if (page.scrollTop + page.clientHeight >= page.scrollHeight - 4) at = all.length - 1
      setActive(at)
      // Keep the current name in view when the row is wider than its space
      const [row, name] = [list.current, list.current?.children[at] as HTMLElement | undefined]
      if (row && name && row.scrollWidth > row.clientWidth) row.scrollLeft = name.offsetLeft - (row.clientWidth - name.offsetWidth) / 2
    }
    page.addEventListener('scroll', mark, { passive: true })
    return () => page.removeEventListener('scroll', mark)
  }, [])

  const go = (i: number) => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    sections()[i]?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
  }

  return (
    <div
      ref={bar}
      className="@container sticky -top-1 z-30 sm:-top-3 lg:-top-5 rounded-xl shadow-lg shadow-black/30 backdrop-blur-md"
      style={{ background: `${mix(sky.mid, '#0c1424', 0.62)}eb` }}
    >
      <div className="flex items-center gap-2 p-1.5">
        <nav ref={list} aria-label="On this tab" className="relative flex min-w-0 flex-1 gap-1 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
          {names.map((name, i) => (
            <button
              key={name}
              onClick={() => go(i)}
              aria-current={active === i ? 'true' : undefined}
              className={`min-h-9 rounded-lg px-3 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white ${
                active === i ? 'bg-white/16 font-semibold text-white' : 'text-white/75 hover:bg-white/8 hover:text-white'
              }`}
            >
              {name}
            </button>
          ))}
        </nav>
        {span && <div className="flex-shrink-0"><SpanPicker {...span} /></div>}
      </div>
    </div>
  )
}
