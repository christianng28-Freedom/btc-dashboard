import { apiPath } from '@/lib/api-path'
import { useQuery } from '@tanstack/react-query'
import type { EquitiesData } from '@/app/api/global/equities/route'

export function useEquitiesData() {
  return useQuery<EquitiesData>({
    queryKey: ['equities-data'],
    queryFn: async () => {
      const res = await fetch(apiPath('/api/global/equities'))
      if (!res.ok) throw new Error('Failed to fetch equities data')
      return res.json() as Promise<EquitiesData>
    },
    staleTime: 5 * 60 * 1000,
    gcTime:    2  * 60 * 60 * 1000, // 2 hours
  })
}