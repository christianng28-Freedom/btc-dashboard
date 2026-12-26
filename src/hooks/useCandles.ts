'use client'
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiPath } from '@/lib/api-path'
import { aggregateWeekly } from '@/lib/calc/weekly'
import type { OHLCV, TimeInterval } from '@/lib/types'
import { useExtendedHistory } from './useExtendedHistory'

interface Candles {
  candles: OHLCV[]
  /** What the candles are. While a new size loads, the last ones stay. */
  shown: TimeInterval
  isLoading: boolean
  isError: boolean
}

async function fetchCandles(interval: TimeInterval): Promise<{ candles: OHLCV[]; shown: TimeInterval }> {
  const res = await fetch(apiPath(`/api/candles?interval=${interval}&limit=1000`))
  if (!res.ok) throw new Error(`Candles fetch failed: ${res.status}`)
  const { candles } = (await res.json()) as { candles: OHLCV[] }
  return { candles, shown: interval }
}

/**
 * Candles of one size. Days and weeks come from the full history the page already
 * holds, so changing between them is instant. Hours are fetched, 1,000 at a time.
 */
export function useCandles(interval: TimeInterval = '1d'): Candles {
  const hours = interval === '1h' || interval === '4h'
  const daily = useExtendedHistory()
  const weekly = useMemo(() => (interval === '1w' ? aggregateWeekly(daily.candles) : []), [interval, daily.candles])
  const hourly = useQuery({
    queryKey: ['candles', interval],
    queryFn: () => fetchCandles(interval),
    enabled: hours,
    staleTime: 60_000,
    refetchInterval: 60_000,
    placeholderData: (last: { candles: OHLCV[]; shown: TimeInterval } | undefined) => last,
  })

  if (hours && hourly.data) return { ...hourly.data, isLoading: hourly.isPlaceholderData, isError: hourly.isError }
  if (interval === '1w') return { ...daily, candles: weekly, shown: '1w' }
  return { ...daily, shown: '1d', isLoading: daily.isLoading || (hours && hourly.isLoading), isError: daily.isError || (hours && hourly.isError) }
}
