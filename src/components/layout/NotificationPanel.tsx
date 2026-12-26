'use client'
import { buttonClass, Segmented } from '@/components/home/ui'
import { isNotificationSupported, type NotificationCategory } from '@/lib/notifications'
import { useNotifications } from '@/providers/NotificationProvider'

function Toggle({ enabled, onChange, label }: { enabled: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={enabled}
      aria-label={label}
      onClick={() => onChange(!enabled)}
      className={`relative h-6 w-10 flex-shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link ${enabled ? 'bg-helps' : 'bg-white/20'}`}
    >
      <span className={`absolute top-1 left-1 size-4 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${enabled ? 'translate-x-4' : ''}`} />
    </button>
  )
}

const CATEGORIES: Array<{ id: NotificationCategory; label: string }> = [
  { id: 'price', label: 'Bitcoin price moves' },
  { id: 'sentiment', label: 'Extreme fear or greed' },
  { id: 'conviction', label: 'Conviction score' },
  { id: 'funding', label: 'Funding rate' },
  { id: 'economic', label: 'Economic releases' },
]
const MOVES = ['3%', '5%', '10%'] as const

function timeAgo(ts: number): string {
  const mins = Math.floor((Date.now() - ts) / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  return hrs < 24 ? `${hrs} h ago` : `${Math.floor(hrs / 24)} d ago`
}

export function NotificationPanel() {
  const { settings, updateSettings, updateCategory, requestPermission, permissionStatus, recentNotifications } = useNotifications()

  return (
    <div className="absolute top-full right-0 z-50 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-white/12 bg-[#16213a]/95 p-4 text-sm text-ink shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl">
      {!isNotificationSupported() ? (
        <p className="text-ink-2">This browser does not support notifications.</p>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <h2 className="font-(family-name:--font-display) text-lg font-bold tracking-tight">Notifications</h2>
            <Toggle label="All notifications" enabled={settings.enabled} onChange={(v) => updateSettings({ enabled: v })} />
          </div>
          {permissionStatus === 'denied' && <p className="mt-2 text-[13px] leading-snug text-serious">▲ Blocked by your browser. Allow notifications for this site in its settings.</p>}
          {permissionStatus === 'default' && (
            <button onClick={requestPermission} className={`${buttonClass} mt-3 w-full`}>Allow notifications in this browser</button>
          )}

          <div className={`mt-4 space-y-3 transition-opacity ${settings.enabled ? '' : 'pointer-events-none opacity-45'}`} inert={!settings.enabled}>
            {CATEGORIES.map(({ id, label }) => (
              <div key={id} className="flex items-center justify-between gap-3">
                <span>{label}</span>
                <Toggle label={label} enabled={settings.categories[id]} onChange={(v) => updateCategory(id, v)} />
              </div>
            ))}
            {settings.categories.price && (
              <div>
                <p className="mb-1.5 text-[13px] text-ink-2">Tell me when Bitcoin moves by</p>
                <Segmented
                  label="Bitcoin move that triggers a notification"
                  options={MOVES}
                  value={`${settings.priceThreshold}%` as (typeof MOVES)[number]}
                  onChange={(v) => updateSettings({ priceThreshold: parseInt(v) as typeof settings.priceThreshold })}
                />
              </div>
            )}
          </div>

          {recentNotifications.length > 0 && (
            <div className="mt-4 border-t border-white/12 pt-3">
              <h3 className="mb-2 text-[13px] text-ink-2">Recent</h3>
              <ul className="space-y-2.5">
                {recentNotifications.map((n) => (
                  <li key={n.id}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-medium">{n.title}</span>
                      <span className="flex-shrink-0 text-xs text-ink-3">{timeAgo(n.firedAt)}</span>
                    </div>
                    <p className="line-clamp-2 text-[13px] leading-snug text-ink-2">{n.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-4 text-xs leading-relaxed text-ink-3">Each alert waits 4 to 20 hours before it can repeat. Install the dashboard as an app to receive them in the background.</p>
        </>
      )}
    </div>
  )
}
