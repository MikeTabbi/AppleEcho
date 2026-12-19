import { motionValue, type MotionValue } from 'motion/react'
import { useCallback, useRef, useSyncExternalStore } from 'react'

import {
  initialPlayerState,
  isIdle,
  type PlayerEvent,
  playerReducer,
  type PlayerState,
} from './player'

/**
 * Holds the player state outside React. The clock ticks up to 120 times a second; only the
 * scene-time motion value changes on a plain tick, so React re-renders on navigation and pause
 * changes, not on every frame. Scenes and the progress bar read `time` directly.
 */
export interface PlayerStore {
  getState: () => PlayerState
  dispatch: (event: PlayerEvent) => void
  subscribe: (listener: () => void) => () => void
  /** Seconds into the current scene's visit, updated every tick. */
  time: MotionValue<number>
}

/** Fields whose change needs a React render. `elapsed` is deliberately not one of them. */
function structurallyEqual(a: PlayerState, b: PlayerState): boolean {
  return (
    a.status === b.status &&
    a.index === b.index &&
    a.visit === b.visit &&
    a.pausedBy === b.pausedBy &&
    a.durations === b.durations &&
    isIdle(a) === isIdle(b)
  )
}

export function createPlayerStore(durations: readonly number[] = []): PlayerStore {
  let state = initialPlayerState(durations)
  const listeners = new Set<() => void>()
  const time = motionValue(0)
  return {
    time,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    dispatch(event) {
      const next = playerReducer(state, event)
      if (next === state) return
      const notify = !structurallyEqual(state, next)
      state = next
      time.set(state.elapsed)
      if (notify) for (const listener of listeners) listener()
    },
  }
}

/** Subscribe to a slice of the player state. Re-renders only when the slice changes. */
export function usePlayerSelector<T>(
  store: PlayerStore,
  selector: (state: PlayerState) => T,
  isEqual: (a: T, b: T) => boolean = Object.is,
): T {
  const cache = useRef<{ state: PlayerState; value: T } | null>(null)
  const getSnapshot = useCallback(() => {
    const state = store.getState()
    const cached = cache.current
    if (cached && cached.state === state) return cached.value
    const value = selector(state)
    if (cached && isEqual(cached.value, value)) {
      cache.current = { state, value: cached.value }
      return cached.value
    }
    cache.current = { state, value }
    return value
  }, [store, selector, isEqual])
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot)
}
