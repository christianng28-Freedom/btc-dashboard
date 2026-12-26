'use client'
import { useCallback, useMemo, useSyncExternalStore } from 'react'

const CHANGE_EVENT = 'stored-state-change'

function subscribe(onChange: () => void): () => void {
  window.addEventListener('storage', onChange)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

/**
 * State kept in this browser only. This dashboard is public, so holdings,
 * alert levels and watchlists must never be sent to the server.
 *
 * `parse` returns null for anything it does not recognise, in which case the
 * fallback is used. Pass module-level constants for `parse` and `fallback`.
 * The setter returns false when the browser refuses to save; null clears.
 */
export function useStoredState<T>(
  key: string,
  parse: (raw: unknown) => T | null,
  fallback: T,
): [T, (next: T | null) => boolean] {
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null)

  const value = useMemo(() => {
    if (raw == null) return fallback
    try {
      return parse(JSON.parse(raw)) ?? fallback
    } catch {
      return fallback
    }
  }, [raw, parse, fallback])

  const set = useCallback(
    (next: T | null) => {
      try {
        if (next === null) window.localStorage.removeItem(key)
        else window.localStorage.setItem(key, JSON.stringify(next))
        window.dispatchEvent(new Event(CHANGE_EVENT))
        return true
      } catch {
        return false
      }
    },
    [key],
  )

  return [value, set]
}

const neverChanges = () => () => {}

/** False during server rendering and hydration, true after. */
export function useMounted(): boolean {
  return useSyncExternalStore(neverChanges, () => true, () => false)
}
