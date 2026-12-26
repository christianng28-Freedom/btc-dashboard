import { useSyncExternalStore } from 'react'

/**
 * A value the chart changes many times a second. Only the parts that read it
 * draw again, not the whole chart.
 */
export interface Store<T> {
  get: () => T
  set: (next: T) => void
  subscribe: (onChange: () => void) => () => void
}

export function createStore<T>(value: T, same: (a: T, b: T) => boolean = Object.is): Store<T> {
  const readers = new Set<() => void>()
  return {
    get: () => value,
    set: (next) => {
      if (same(value, next)) return
      value = next
      readers.forEach((r) => r())
    },
    subscribe: (onChange) => {
      readers.add(onChange)
      return () => readers.delete(onChange)
    },
  }
}

export const useStore = <T,>(store: Store<T>): T => useSyncExternalStore(store.subscribe, store.get, store.get)
