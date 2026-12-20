/**
 * Collision-aware placement for the Inner Circle name labels.
 *
 * Each sphere's label prefers to sit just below it. When that spot would overlap a label placed
 * earlier (higher rank wins) or cover another sphere, the next candidate is tried: above, then
 * further below, then further above. The candidate with the least overlap wins, and earlier
 * candidates win ties, so labels move only when they must. The layout is a pure function of the
 * sphere positions and the measured label sizes, so it is deterministic per frame. The scene
 * smooths changes between frames with a spring, so a label glides instead of jumping.
 */

export interface LabelItem {
  id: number
  /** Sphere centre in pixels, relative to any shared origin. */
  x: number
  y: number
  radius: number
  width: number
  height: number
}

export interface LabelPlacement {
  id: number
  /** Offset of the label's top edge from the sphere centre. */
  dy: number
  side: 'below' | 'above'
  overlap: number
}

interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

const GAP = 8

function rectFor(item: LabelItem, dy: number): Rect {
  return { left: item.x - item.width / 2, right: item.x + item.width / 2, top: item.y + dy, bottom: item.y + dy + item.height }
}

function rectOverlap(a: Rect, b: Rect): number {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  return w > 0 && h > 0 ? w * h : 0
}

/** Overlap of a rectangle with a circle's bounding square, scaled to the circle's share of it. */
function circleOverlap(r: Rect, item: LabelItem): number {
  const square = { left: item.x - item.radius, right: item.x + item.radius, top: item.y - item.radius, bottom: item.y + item.radius }
  return rectOverlap(r, square) * (Math.PI / 4)
}

export function candidates(item: LabelItem): { dy: number; side: 'below' | 'above' }[] {
  const below = item.radius + GAP
  const above = -item.radius - GAP - item.height
  const step = item.height + GAP / 2
  return [
    { dy: below, side: 'below' },
    { dy: above, side: 'above' },
    { dy: below + step, side: 'below' },
    { dy: above - step, side: 'above' },
    { dy: below + 2 * step, side: 'below' },
  ]
}

/** Place labels in priority order (the array order; pass rank 1 first). */
export function layoutLabels(items: readonly LabelItem[]): LabelPlacement[] {
  const placed: Rect[] = []
  const out: LabelPlacement[] = []
  for (const item of items) {
    let best: { dy: number; side: 'below' | 'above'; score: number } | null = null
    for (const candidate of candidates(item)) {
      const rect = rectFor(item, candidate.dy)
      let score = 0
      for (const other of placed) score += rectOverlap(rect, other)
      for (const sphere of items) if (sphere.id !== item.id) score += 0.5 * circleOverlap(rect, sphere)
      if (best === null || score < best.score - 0.5) best = { ...candidate, score }
      if (score === 0) break
    }
    const chosen = best ?? { ...candidates(item)[0]!, score: 0 }
    placed.push(rectFor(item, chosen.dy))
    out.push({ id: item.id, dy: chosen.dy, side: chosen.side, overlap: chosen.score })
  }
  return out
}

/** Total overlap between labels, for tests and the dev overlay. */
export function labelOverlap(items: readonly LabelItem[], placements: readonly LabelPlacement[]): number {
  const rects = placements.map((p) => rectFor(items.find((i) => i.id === p.id)!, p.dy))
  let total = 0
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) total += rectOverlap(rects[i]!, rects[j]!)
  return total
}
