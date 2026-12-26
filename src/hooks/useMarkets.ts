'use client'
import { apiPath } from '@/lib/api-path'
import { useQuery } from '@tanstack/react-query'
import type { MarketsData } from '@/app/api/markets/route'

async function fetchMarkets(): Promise<MarketsData> {
  const res = await fetch(apiPath('/api/markets'))
  if (!res.ok) throw new Error(`Markets fetch failed: ${res.status}`)
  return res.json() as Promise<MarketsData>
}

/** Shared by the top bar and the home page, so both always show the same prices. */
export function useMarkets() {
  return useQuery({
    queryKey: ['markets'],
    queryFn: fetchMarkets,
    staleTime: 240_000,
    refetchInterval: 300_000,
    retry: 2,
  })
}
