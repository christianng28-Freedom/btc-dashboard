import type { FeedStatus } from '@/app/api/markets/route'
import { shortDate } from './ui'

export function DataSources({ feeds, generatedAt }: { feeds: FeedStatus[]; generatedAt: string }) {
  const failed = feeds.filter((f) => !f.ok)
  const late = feeds.filter((f) => f.ok && f.late)
  const problems = failed.length + late.length
  return (
      <details>
        <summary className="cursor-pointer text-sm text-ink-2 hover:text-ink">
          <span className="font-medium text-ink">Data sources</span>:{' '}
          {problems === 0 ? (
            `all ${feeds.length} up to date`
          ) : (
            <span className="text-serious">
              ▲ {[failed.length && `${failed.length} missing`, late.length && `${late.length} late`].filter(Boolean).join(', ')}
            </span>
          )}
          , checked {new Date(generatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
        </summary>
        <ul className="mt-4 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {feeds.map((f) => (
            <li key={f.id} className="flex justify-between gap-3 border-t border-line py-1.5 text-sm">
              <span className="text-ink-2">{f.name}</span>
              <span className={`shrink-0 tabular-nums ${f.ok && !f.late ? 'text-ink' : 'text-serious'}`}>
                {!f.ok ? '▲ no response' : `${f.late ? '▲ late, ' : ''}${shortDate(f.asOf!)}`}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-ink-3">
          Prices from Yahoo Finance, refreshed every five minutes. Yields, spreads and economic figures from FRED, which
          publishes yields and spreads a business day or so later.
        </p>
      </details>
  )
}
