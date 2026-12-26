import { NextResponse } from 'next/server'
import { fetchFearGreed } from '@/lib/api/alternative-me'
import { thin } from '@/lib/calc/series-stats'

/** Five years. */
const DAYS = 1830

/**
 * The source now and then answers with a history of another length, as if it
 * were passing on someone else's request. So ask again until it is long enough,
 * and settle for the longest.
 */
async function fetchHistory() {
  let best = await fetchFearGreed(DAYS)
  for (let tries = 1; tries < 4 && best.data.length < DAYS; tries++) {
    await new Promise((r) => setTimeout(r, 400 * tries))
    const next = await fetchFearGreed(DAYS).catch(() => best)
    if (next.data.length > best.data.length) best = next
  }
  return best
}

export async function GET() {
  try {
    const all = await fetchHistory() // Newest first
    const history = thin(
      all.data
        .slice(0, DAYS)
        .map((d) => ({ date: new Date(Number(d.timestamp) * 1000).toISOString().slice(0, 10), value: Number(d.value) }))
        .reverse(),
    )
    return NextResponse.json({ ...all, data: all.data.slice(0, 31), history }, {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=300',
      },
    })
  } catch (err) {
    console.error('fear-greed route error:', err)
    return NextResponse.json({ error: 'Failed to fetch Fear & Greed data' }, { status: 502 })
  }
}
