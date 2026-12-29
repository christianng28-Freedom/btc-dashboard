import { apiPath } from '@/lib/api-path'
import { queryOptions, useQuery } from '@tanstack/react-query'
import type { OHLCV } from '@/lib/types'

const NONE: OHLCV[] = []

async function fetchExtendedHistory(): Promise<OHLCV[]> {
  const res = await fetch(apiPath('/api/history-extended'))
  if (!res.ok) throw new Error('Failed to fetch extended historical data')
  const data = (await res.json()) as { candles: OHLCV[] }
  return data.candles
}

export const extendedHistory = queryOptions({
  queryKey: ['btc-history-extended'],
  queryFn: fetchExtendedHistory,
  staleTime: 3_600_000, // 1 hour
  retry: 2,
})

/**
 * Every daily candle since 2014. This is the only download of daily prices: the
 * price chart, the weekly candles and `useHistoricalData` are all cut from it.
 */
export function useExtendedHistory(select?: (candles: OHLCV[]) => OHLCV[]) {
  const { data, isLoading, isError } = useQuery({ ...extendedHistory, select })

  return {
    candles: data ?? NONE,
    isLoading,
    isError,
  }
}
