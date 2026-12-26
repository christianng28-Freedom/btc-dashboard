'use client'
import { apiPath } from '@/lib/api-path'
import { useQuery } from '@tanstack/react-query'
import type { FearGreedResponse, FearGreedEntry } from '@/lib/api/alternative-me'
import type { Point } from '@/lib/calc/series-stats'

type FearGreedData = FearGreedResponse & { history: Point[] }

async function fetchFearGreed(): Promise<FearGreedData> {
  const res = await fetch(apiPath('/api/fear-greed'))
  if (!res.ok) throw new Error(`Fear & Greed fetch failed: ${res.status}`)
  return res.json() as Promise<FearGreedData>
}

export interface FearGreedResult {
  current: FearGreedEntry | null
  /** Five years, oldest first: daily for the past year. */
  history: Point[] | undefined
  isLoading: boolean
  isError: boolean
}

export function useFearGreed(): FearGreedResult {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['fear-greed'],
    queryFn: fetchFearGreed,
    staleTime: 3_600_000, // 1 hour
  })

  return { current: data?.data[0] ?? null, history: data?.history, isLoading, isError }
}
