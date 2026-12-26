'use client'
import { useCallback } from 'react'
import { useStoredState } from '@/hooks/useStoredState'
import { shiftMonths } from '@/lib/calc/series-stats'
import { yearsAgo } from './series'

/** The periods a tab can offer, and how many years each covers. */
const SPANS = {
  '3M': 0.25, '6M': 0.5, '1Y': 1, '2Y': 2, '3Y': 3, '4Y': 4, '5Y': 5, '10Y': 10, '15Y': 15, '20Y': 20, '30Y': 30, All: 99,
} as const
export type Span = keyof typeof SPANS

const WORDS: Record<Span, string> = {
  '3M': 'three months', '6M': 'six months', '1Y': 'year', '2Y': 'two years', '3Y': 'three years', '4Y': 'four years', '5Y': 'five years',
  '10Y': 'ten years', '15Y': '15 years', '20Y': '20 years', '30Y': '30 years', All: '',
}
const parse = (raw: unknown): Span | null => (typeof raw === 'string' && raw in SPANS ? (raw as Span) : null)

export interface SpanControl {
  options: readonly Span[]
  value: Span
  onChange: (v: Span) => void
}

export type Cut = ReturnType<typeof useSpan>['cut']

/** One date range for every chart on a tab, remembered in this browser. */
export function useSpan(tab: string, options: readonly Span[], usual: Span) {
  const [stored, store] = useStoredState<Span | null>(`span-${tab}`, parse, null)
  const value = stored && options.includes(stored) ? stored : usual
  // Kept the same between renders, for the memos that depend on it
  const cut = useCallback(<T extends { date: string }>(series: T[] | undefined): T[] => {
    const last = series?.[series.length - 1]
    if (!series || !last) return []
    const from = shiftMonths(last.date, -Math.round(SPANS[value] * 12))
    const first = series.findIndex((p) => p.date > from)
    return series.slice(Math.max(0, first - 1))
  }, [value])
  return {
    /** The range in years, once somebody has picked one. */
    picked: stored && options.includes(stored) ? SPANS[stored] : undefined,
    start: yearsAgo(SPANS[value]),
    /**
     * The part of a series inside the range, counted back from its own last
     * reading. It opens with the reading in force on that date, so changes match
     * the ones the price tiles quote.
     */
    cut,
    /** "over the past five years" */
    over: value === 'All' ? 'since the first reading' : `over the past ${WORDS[value]}`,
    control: { options, value, onChange: store } satisfies SpanControl,
  }
}
