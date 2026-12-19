import { useEffect } from 'react'

import { isIdle } from './player'
import type { PlayerStore } from './store'

/**
 * Drives the player with requestAnimationFrame while it is running, using real elapsed time
 * (never a per-frame increment: this display runs at 120 Hz). Stops requesting frames when paused,
 * hidden, ended, or when the opening has finished its sequence and waits for Begin.
 * `running` must come from a structural selector so the effect restarts when that changes.
 */
export function usePlayerClock(
  store: PlayerStore,
  running: boolean,
  onFrame?: (frameMs: number, now: number) => void,
): void {
  useEffect(() => {
    if (!running) return
    let frame = 0
    let last: number | null = null
    const step = (now: number) => {
      if (last !== null) {
        store.dispatch({ type: 'TICK', dt: (now - last) / 1000 })
        onFrame?.(now - last, now)
      }
      last = now
      if (isIdle(store.getState())) return
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [store, running, onFrame])
}

/** Hidden windows pause the story, so nothing advances or renders while minimized. */
export function useVisibilityPause(store: PlayerStore): void {
  useEffect(() => {
    const sync = () =>
      store.dispatch({ type: document.hidden ? 'PAUSE' : 'RESUME', reason: 'hidden' })
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [store])
}
