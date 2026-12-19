import { type RefObject, useEffect } from 'react'

const SWIPE_PX = 60
const WHEEL_PX = 110
const LOCK_MS = 700

/**
 * Touch swipes and two-finger horizontal trackpad swipes step through the story. Thresholded and
 * debounced so a single gesture moves one scene. Vertical movement is ignored.
 */
export function useSwipeNavigation(ref: RefObject<HTMLElement | null>, onNext: () => void, onPrev: () => void) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let start: { x: number; y: number } | null = null
    let accumulated = 0
    let lockedUntil = 0
    let resetTimer = 0

    const fire = (direction: 1 | -1) => {
      const now = performance.now()
      if (now < lockedUntil) return
      lockedUntil = now + LOCK_MS
      if (direction > 0) onNext()
      else onPrev()
    }
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return
      start = { x: e.clientX, y: e.clientY }
    }
    const up = (e: PointerEvent) => {
      if (!start) return
      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      start = null
      if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) fire(dx < 0 ? 1 : -1)
    }
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
      accumulated += e.deltaX
      window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(() => (accumulated = 0), 200)
      if (Math.abs(accumulated) > WHEEL_PX) {
        fire(accumulated > 0 ? 1 : -1)
        accumulated = 0
      }
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointerup', up)
    el.addEventListener('wheel', wheel, { passive: true })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('wheel', wheel)
      window.clearTimeout(resetTimer)
    }
  }, [ref, onNext, onPrev])
}
