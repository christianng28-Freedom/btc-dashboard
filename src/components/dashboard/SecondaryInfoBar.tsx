'use client'
import { useQuery } from '@tanstack/react-query'
import type { MempoolStats } from '@/app/api/mempool-stats/route'
import { Figure } from '@/components/home/ui'
import { stateOf, Tile, Waiting } from '@/components/look/tiles'
import { apiPath } from '@/lib/api-path'

async function fetchMempoolStats(): Promise<MempoolStats> {
  const res = await fetch(apiPath('/api/mempool-stats'))
  if (!res.ok) throw new Error('Mempool stats fetch failed')
  return res.json() as Promise<MempoolStats>
}

function ago(seconds: number | null): string {
  if (seconds === null) return 'n/a'
  if (seconds < 60) return 'Just now'
  const mins = Math.floor(seconds / 60)
  return mins < 60 ? `${mins} min ago` : `${Math.floor(mins / 60)} h ${mins % 60} min ago`
}

/** How busy the Bitcoin network is. */
export function SecondaryInfoBar() {
  const query = useQuery({ queryKey: ['mempool-stats'], queryFn: fetchMempoolStats, staleTime: 60_000, refetchInterval: 60_000 })
  const { data } = query
  return (
    <Tile tone="ocean">
      {data ? (
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 xl:grid-cols-5">
          <Figure label="Block height" value={data.blockHeight.toLocaleString('en-GB')} detail="Latest block" />
          <Figure label="Last block" value={ago(data.timeSinceBlock)} detail={data.timeSinceBlock !== null && data.timeSinceBlock > 1200 ? 'Slow: usually about 10 min' : 'Usually about 10 min apart'} />
          <Figure label="Waiting to confirm" value={data.mempoolCount.toLocaleString('en-GB')} detail={`transactions, ${(data.mempoolVsize / 1e6).toFixed(1)} MB`} />
          <Figure label="Fast fee" value={`${data.fastFee} sat/vB`} detail="Confirms in the next block" />
          <Figure label="Average fee" value={`${data.halfHourFee} sat/vB`} detail="Confirms in about 30 min" />
        </div>
      ) : (
        <Waiting state={stateOf(query)} height={72} />
      )}
    </Tile>
  )
}
