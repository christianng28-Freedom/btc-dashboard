'use client'
import {
  createContext,
  useCallback,
  useContext,
  useState,
} from 'react'
import dynamic from 'next/dynamic'
import { useMounted } from '@/hooks/useStoredState'
import {
  loadSettings,
  saveSettings,
  loadCooldowns,
  saveCooldowns,
  loadHistory,
  saveHistory,
  pushHistory,
  isCooledDown,
  markCooledDown,
  isNotificationSupported,
  COOLDOWN_HOURS,
  type NotificationSettings,
  type CooldownRecord,
  type NotificationCategory,
  type NotificationHistoryEntry,
} from '@/lib/notifications'

// Watching for alerts takes Bitcoin's full history and every score, so neither the
// code nor the data is loaded until this reader has allowed alerts
const NotificationWatchers = dynamic(() => import('./NotificationWatchers').then((m) => m.NotificationWatchers), { ssr: false })

interface NotificationContextValue {
  settings: NotificationSettings
  updateSettings: (patch: Partial<NotificationSettings>) => void
  updateCategory: (category: NotificationCategory, enabled: boolean) => void
  requestPermission: () => Promise<void>
  permissionStatus: NotificationPermission | 'unsupported'
  lastFiredAt: number | null
  recentNotifications: NotificationHistoryEntry[]
}

const NotificationContext = createContext<NotificationContextValue>({
  settings: {
    enabled: false,
    categories: { price: true, sentiment: true, conviction: true, funding: true, economic: true },
    priceThreshold: 5,
  },
  updateSettings: () => {},
  updateCategory: () => {},
  requestPermission: async () => {},
  permissionStatus: 'default',
  lastFiredAt: null,
  recentNotifications: [],
})

export function useNotifications() {
  return useContext(NotificationContext)
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<NotificationSettings>(() => {
    if (typeof window === 'undefined') return {
      enabled: true,
      categories: { price: true, sentiment: true, conviction: true, funding: true, economic: true },
      priceThreshold: 5,
    }
    return loadSettings()
  })
  const [cooldowns, setCooldowns] = useState<CooldownRecord>(() => {
    if (typeof window === 'undefined') return {}
    return loadCooldowns()
  })
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermission | 'unsupported'>(
    () => {
      if (!isNotificationSupported()) return 'unsupported'
      return Notification.permission
    }
  )
  const [lastFiredAt, setLastFiredAt] = useState<number | null>(null)
  const [recentNotifications, setRecentNotifications] = useState<NotificationHistoryEntry[]>(() => {
    if (typeof window === 'undefined') return []
    return loadHistory()
  })

  const updateSettings = useCallback((patch: Partial<NotificationSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      saveSettings(next)
      return next
    })
  }, [])

  const updateCategory = useCallback((category: NotificationCategory, enabled: boolean) => {
    setSettings((prev) => {
      const next = {
        ...prev,
        categories: { ...prev.categories, [category]: enabled },
      }
      saveSettings(next)
      return next
    })
  }, [])

  const requestPermission = useCallback(async () => {
    if (!isNotificationSupported()) return
    const result = await Notification.requestPermission()
    setPermissionStatus(result)
  }, [])

  const fireNotification = useCallback(
    (title: string, body: string, tag: string, category: NotificationCategory) => {
      if (!isNotificationSupported()) return
      if (Notification.permission !== 'granted') return
      if (!settings.enabled) return
      if (!settings.categories[category]) return
      if (isCooledDown(tag, cooldowns, COOLDOWN_HOURS[category])) return

      // Update cooldowns
      const nextCooldowns = markCooledDown(tag, cooldowns)
      setCooldowns(nextCooldowns)
      saveCooldowns(nextCooldowns)
      const now = Date.now()
      setLastFiredAt(now)

      // Store in history
      setRecentNotifications((prev) => {
        const next = pushHistory({ title, body, category, firedAt: now }, prev)
        saveHistory(next)
        return next
      })

      const icon = '/apple-touch-icon.png'
      const options: NotificationOptions = { body, tag, icon }

      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        new Notification(title, options)
      } else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => {
            if (reg.active) {
              reg.active.postMessage({ type: 'SHOW_NOTIFICATION', title, body, tag, icon })
            }
          })
          .catch(() => {
            // Fallback: try direct notification
            new Notification(title, options)
          })
      }
    },
    [settings, cooldowns]
  )

  // The page arrives built without watchers, so they join after it has loaded
  const mounted = useMounted()
  const canAlert = mounted && settings.enabled && permissionStatus === 'granted'

  return (
    <NotificationContext.Provider
      value={{
        settings,
        updateSettings,
        updateCategory,
        requestPermission,
        permissionStatus,
        lastFiredAt,
        recentNotifications,
      }}
    >
      {canAlert && <NotificationWatchers settings={settings} fire={fireNotification} />}
      {children}
    </NotificationContext.Provider>
  )
}
