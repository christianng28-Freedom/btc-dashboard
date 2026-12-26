// Runs once at Next.js server startup.
export async function register() {
  // The import sits inside this check so the Edge build leaves it out
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Prefer IPv4 for outbound fetches. On machines with a broken IPv6 path,
    // Node's default verbatim DNS order makes fetches to IPv6-enabled hosts
    // (Yahoo Finance, CoinGecko, Alternative.me) fail with "fetch failed" while
    // IPv4-only hosts work. Harmless where IPv6 is fine.
    const dns = await import('node:dns')
    dns.setDefaultResultOrder('ipv4first')
  }
}
