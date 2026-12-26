import { fetchFREDSeries } from '@/lib/api/fred'
import { lastOnOrBefore, toPoints, yoySeries, type Point } from '@/lib/calc/series-stats'

/**
 * US economic series from FRED, from January three years ago. Shared by the
 * home page's figures and its charts, so both come from the same responses.
 * A series whose request fails comes back empty.
 */
export async function loadUsMacro(today: string) {
  const start = `${Number(today.slice(0, 4)) - 3}-01-01`
  const fred = async (id: string, scale = 1): Promise<Point[]> => {
    try {
      return toPoints(await fetchFREDSeries(id, start, 3600), scale)
    } catch (err) {
      console.warn(`[us-macro] ${id} failed:`, err instanceof Error ? err.message : err)
      return []
    }
  }

  const [fedLow, fedHigh, cpi, corePce, ppi, unrate, payrolls, gdp, retail, m2, walcl, tga, rrp] = await Promise.all([
    fred('DFEDTARL'),
    fred('DFEDTARU'),
    fred('CPIAUCSL'),
    fred('PCEPILFE'),
    fred('PPIFIS'),
    fred('UNRATE'),
    fred('PAYEMS'),
    fred('A191RL1Q225SBEA'),
    fred('RSAFS'),
    fred('M2SL'),
    fred('WALCL', 1 / 1000), // $m to $bn
    fred('WTREGEN', 1 / 1000), // $m to $bn
    fred('RRPONTSYD'), // already $bn
  ])

  // Fed balance sheet less Treasury cash and reverse repo, all taken on the
  // same Wednesday so a one-day repo swing is not read as a weekly change.
  const netLiquidity: Point[] = walcl.flatMap((p) => {
    const t = lastOnOrBefore(tga, p.date)
    const r = lastOnOrBefore(rrp, p.date)
    return t && r ? [{ date: p.date, value: p.value - t.value - r.value }] : []
  })

  return {
    fedLow, fedHigh, cpi, corePce, ppi, unrate, payrolls, gdp, retail, m2, walcl, tga, rrp,
    cpiYoY: yoySeries(cpi),
    corePceYoY: yoySeries(corePce),
    ppiYoY: yoySeries(ppi),
    m2YoY: yoySeries(m2),
    netLiquidity,
  }
}
