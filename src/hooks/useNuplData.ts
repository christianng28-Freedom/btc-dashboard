import { apiPath } from '@/lib/api-path'
import { useQuery } from '@tanstack/react-query'
import type { MvrvPoint } from '@/app/api/nupl/route'

export interface NuplDataPoint extends MvrvPoint {
  nupl: number
}

export function useNuplData() {
  return useQuery<NuplDataPoint[]>({
    queryKey: ['nupl'],
    queryFn: async () => {
      const res = await fetch(apiPath('/api/nupl'))
      if (!res.ok) throw new Error('Failed to fetch NUPL data')
      const json = await res.json()
      // (market cap - realised cap) / market cap is the same as 1 - 1 / MVRV.
      // Realised cap itself is a paid CoinMetrics metric; the ratio is free.
      return (json.data as MvrvPoint[]).map((d) => ({ ...d, nupl: d.mvrv > 0 ? 1 - 1 / d.mvrv : 0 }))
    },
    staleTime: 1000 * 60 * 60 * 6, // 6 hours
    retry: 2,
  })
}
