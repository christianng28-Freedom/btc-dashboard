'use client'
import { apiPath } from '@/lib/api-path'
import { useQuery } from '@tanstack/react-query'
import type { MarketHistory } from '@/app/api/markets/history/route'

async function fetchHistory(): Promise<MarketHistory> {
  const res = await fetch(apiPath('/api/markets/history'))
  if (!res.ok) throw new Error(`Market history fetch failed: ${res.status}`)
  return res.json() as Promise<MarketHistory>
}

export function useMarketHistory() {
  return useQuery({ queryKey: ['market-history'], queryFn: fetchHistory, staleTime: 900_000, retry: 2 })
}
