import { orbitLayout } from '../stage/rings'
import { springCurve } from './kit/timeline'

/** Rank → orbit and starting angle. The most-contacted person sits on the middle orbit, not the
 * innermost: size shows message count; nothing about position implies closeness. */
const PLACEMENT = [
  { ring: 1, angle: 0.32 },
  { ring: 0, angle: 1.18 },
  { ring: 2, angle: 1.72 },
  { ring: 0, angle: 0.62 },
  { ring: 2, angle: 0.78 },
] as const

const bouncy = springCurve(0.3)

export const arrivalTime = (rank: number) => 1.3 + (5 - rank) * 0.72

export interface OrbitPoint {
  x: number
  y: number
  depth: number
}

/** Position on its orbit at time t, in stage units; depth +1 is nearest the viewer. */
export function orbitPoint(rank: number, t: number, aspect: number, reduced: boolean): OrbitPoint {
  const layout = orbitLayout(aspect)
  const place = PLACEMENT[(rank - 1) % PLACEMENT.length] ?? PLACEMENT[0]
  const r = layout.radii[place.ring] ?? layout.radii[0]
  const omega = 0.06 / Math.pow(r, 1.5) // outer orbits move more slowly; never over 10°/s
  const arrive = arrivalTime(rank)
  const theta = place.angle * Math.PI + (reduced ? 0 : Math.max(0, t - arrive) * omega)
  const grow = reduced ? 1 : bouncy(Math.min(1, Math.max(0, (t - arrive) / 1.1)))
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  return {
    x: layout.cx + r * cos * grow,
    y: layout.cy + r * sin * Math.cos(layout.tilt) * grow,
    depth: sin,
  }
}

