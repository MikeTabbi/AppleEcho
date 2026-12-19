import { createContext, use } from 'react'

/** The player's viewport in stage units (stage/rings.ts): u = half the shorter side. */
export interface StageGeometry {
  width: number
  height: number
  u: number
  aspect: number
  wide: boolean
}

export function geometryFor(width: number, height: number): StageGeometry {
  const w = Math.max(1, width)
  const h = Math.max(1, height)
  return { width: w, height: h, u: Math.min(w, h) / 2, aspect: w / h, wide: w / h >= 1.15 }
}

export const StageGeometryContext = createContext<StageGeometry>(geometryFor(1280, 800))

export function useStageGeometry(): StageGeometry {
  return use(StageGeometryContext)
}

/** Stage coordinates → pixels in the player. */
export function toPixels(g: StageGeometry, x: number, y: number) {
  return { left: g.width / 2 + x * g.u, top: g.height / 2 + y * g.u }
}

/** On a tall (phone) screen, copy sits in a column from just below an object to just above the
 * player controls; it scrolls if an opened detail makes it longer than that. */
export function tallCopyStyle(g: StageGeometry, objectBottom: number) {
  return { top: Math.round(g.height / 2 + objectBottom * g.u + 18) }
}
