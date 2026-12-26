// Finnhub, free tier: valuation and earnings for the Equities page watchlist.
// Requires FINNHUB_API_KEY. Prices and 52-week ranges come from Yahoo instead:
// Finnhub gives a foreign company's range in its home currency (TSMC's in
// Taiwan dollars against a US dollar price) and has no price for many
// non-US listings.

const FINNHUB_BASE = 'https://finnhub.io/api/v1'
const TTL = 21600 // six hours; these change when a company reports

export interface CompanyFigures {
  name: string | null
  /** In `currency`, absolute. */
  marketCap: number | null
  currency: string | null
  peTTM: number | null
  epsGrowthYoY: number | null // percent
}

interface FinnhubMetricResponse {
  metric?: Record<string, number | null | undefined>
}

interface FinnhubProfile {
  name?: string
  currency?: string
  marketCapitalization?: number // millions of `currency`
}

// Accept either name: FINNHUB_API_KEY (used locally) or FINNHUB_KEY (on Vercel)
function apiKey(): string {
  const key = process.env.FINNHUB_API_KEY ?? process.env.FINNHUB_KEY
  if (!key) throw new Error('FINNHUB_API_KEY is not set')
  return key
}

async function getJson<T>(path: string): Promise<T> {
  const sep = path.includes('?') ? '&' : '?'
  const url = `${FINNHUB_BASE}${path}${sep}token=${apiKey()}`
  const res = await fetch(url, { next: { revalidate: TTL }, signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`Finnhub ${path}: ${res.status}`)
  return (await res.json()) as T
}

function num(v: number | null | undefined): number | null {
  return typeof v === 'number' && isFinite(v) ? v : null
}

export async function fetchCompanyFigures(symbol: string): Promise<CompanyFigures> {
  const s = encodeURIComponent(symbol)
  const [metrics, profile] = await Promise.all([
    getJson<FinnhubMetricResponse>(`/stock/metric?symbol=${s}&metric=all`),
    getJson<FinnhubProfile>(`/stock/profile2?symbol=${s}`),
  ])
  const m = metrics.metric ?? {}
  const millions = num(profile.marketCapitalization)
  return {
    name: profile.name?.trim() || null,
    marketCap: millions != null ? millions * 1_000_000 : null,
    currency: profile.currency ?? null,
    peTTM: num(m.peTTM),
    epsGrowthYoY: num(m.epsGrowthTTMYoy),
  }
}
