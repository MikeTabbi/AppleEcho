import { seededRandom } from '../../engine/seed'
import { beat, curves } from '../kit/timeline'

/**
 * The message particle field, as pure functions of time, so a replay draws the same frames.
 * Stage units (see stage/rings.ts). Received messages stream in from the left, sent from the
 * right, in proportion to the real counts; they settle into a ring around the total. When the
 * breakdown opens (`split` → 1) they part into two halves: received left, sent right.
 */

export interface Particle {
  sent: boolean
  sx: number
  sy: number
  bend: number
  delay: number
  travel: number
  angle: number
  splitAngle: number
  radius: number
  size: number
  drift: number
}

export const RING_RADIUS = 0.56

export function makeParticles(seed: number, count: number, sentShare: number, halfWidth: number, halfHeight: number): Particle[] {
  const random = seededRandom(seed)
  const particles: Particle[] = []
  const sentCount = Math.round(count * sentShare)
  for (let i = 0; i < count; i++) {
    const sent = i < sentCount
    const side = sent ? 1 : -1
    const angle = random() * Math.PI * 2
    // Split halves keep a clear gap around the vertical axis where the number sits.
    const halfAngle = -Math.PI / 2 + 0.35 + random() * (Math.PI - 0.7)
    particles.push({
      sent,
      sx: side * (halfWidth + 0.15 + random() * 0.5),
      sy: (random() - 0.5) * halfHeight * 2.2,
      bend: (random() - 0.5) * 1.4,
      delay: 0.5 + random() * 3.8,
      travel: 1.5 + random() * 1.3,
      angle,
      splitAngle: sent ? halfAngle : Math.PI - halfAngle,
      radius: RING_RADIUS + (random() + random() + random() - 1.5) * 0.09,
      size: 0.6 + random() * 1.1,
      drift: (random() - 0.5) * 0.12,
    })
  }
  return particles
}

/** Position of a particle at scene time `t` with the breakdown open by `split` (0–1). */
export function particlePosition(p: Particle, t: number, split: number, reduced: boolean) {
  const settled = reduced ? 1 : beat(t, p.delay, p.travel, curves.inOut)
  const orbit = Math.max(0, t - p.delay - p.travel) * p.drift
  const ringAngle = p.angle + orbit
  // Bounded drift, so a parted particle never crosses to the other side.
  const halfAngle = p.splitAngle + Math.sin(orbit) * 0.15
  const angle = ringAngle + (halfAngle - ringAngle) * split
  const radius = p.radius * (1 + split * 0.55)
  const tx = Math.cos(angle) * radius * (1 + split * 0.35)
  const ty = Math.sin(angle) * radius
  // Quadratic path from the edge, bent so streams curve in rather than travel in straight lines.
  const cx = (p.sx + tx) / 2
  const cy = (p.sy + ty) / 2 + p.bend
  const u = settled
  const x = (1 - u) * (1 - u) * p.sx + 2 * (1 - u) * u * cx + u * u * tx
  const y = (1 - u) * (1 - u) * p.sy + 2 * (1 - u) * u * cy + u * u * ty
  const alpha = reduced ? 1 : Math.min(1, beat(t, p.delay, 0.6, curves.standard))
  return { x, y, alpha }
}
