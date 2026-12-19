import type { StagePose } from '../engine/types'

/**
 * The persistent echo stage: three rings and a core that stay on screen for the whole story and
 * change role from scene to scene (echo → gathering halo → clock bezels → orbits → emblem frame →
 * folded echo). This is the shared element that connects the scenes.
 *
 * Coordinates: the stage unit `u` is half the viewport's shorter side; the origin is the viewport
 * centre; y points down. Both renderers (SVG and WebGL) draw from the same numbers, so their
 * silhouettes match: a ring is a circle of radius `r` turned by `tiltX` about the horizontal axis
 * and `tiltY` about the vertical axis, then rolled by `roll`, seen without perspective.
 *
 * Everything here is pure, so pose changes are interruptible and safe under rapid skipping:
 * `stepStage` always eases the current state toward the latest target, whatever it was doing.
 */

export interface RingState {
  x: number
  y: number
  r: number
  tiltX: number
  tiltY: number
  roll: number
  opacity: number
}

export interface CoreState {
  x: number
  y: number
  r: number
  opacity: number
}

export interface StageState {
  rings: [RingState, RingState, RingState]
  core: CoreState
}

/** Idle movement layered on top of a pose: a slow swing that makes the object feel physical. */
export interface PoseLife {
  /** Amplitude of the swing about the vertical axis, radians. */
  swing: number
  /** Angular speed of the swing, radians per second (kept slow: ≤ 10°/s of actual rotation). */
  speed: number
}

export interface PoseTarget extends StageState {
  life: PoseLife
}

const ring = (
  x: number,
  y: number,
  r: number,
  opacity: number,
  tiltX = 0,
  tiltY = 0,
  roll = 0,
): RingState => ({ x, y, r, tiltX, tiltY, roll, opacity })

/** The echo mark's geometry (EchoMark.tsx, viewBox 120, centre 60), as offsets in mark units. */
const MARK = {
  core: { dx: -16 / 60, r: 9 / 60 },
  rings: [
    { dx: -10 / 60, r: 20 / 60, opacity: 1 },
    { dx: -2 / 60, r: 33 / 60, opacity: 0.78 },
    { dx: 8 / 60, r: 47 / 60, opacity: 0.55 },
  ],
} as const

function echoAt(cx: number, cy: number, scale: number, tilts: readonly number[]): StageState {
  const [a, b, c] = MARK.rings
  return {
    rings: [
      ring(cx + a.dx * scale, cy, a.r * scale, a.opacity, tilts[0] ?? 0, 0),
      ring(cx + b.dx * scale, cy, b.r * scale, b.opacity, tilts[1] ?? 0, 0),
      ring(cx + c.dx * scale, cy, c.r * scale, c.opacity, tilts[2] ?? 0, 0),
    ],
    core: { x: cx + MARK.core.dx * scale, y: cy, r: MARK.core.r * scale, opacity: 1 },
  }
}

/** Orbit geometry shared with the Inner Circle scene, so DOM spheres ride the drawn rings. */
export function orbitLayout(aspect: number) {
  const wide = aspect >= 1.15
  return {
    cx: 0,
    cy: wide ? 0.03 : -0.3,
    radii: wide ? ([0.52, 0.86, 1.2] as const) : ([0.3, 0.5, 0.7] as const),
    tilt: 1.22, // cos ≈ 0.34: orbits seen from slightly above
  }
}

/** Clock geometry shared with the FaceTime scene. */
export function clockLayout(aspect: number) {
  const wide = aspect >= 1.15
  return wide
    ? { cx: -0.92, cy: 0.02, radii: [0.6, 0.72, 0.84] as const }
    : { cx: 0, cy: -1.12, radii: [0.34, 0.41, 0.48] as const }
}

/** Emblem geometry shared with the Personality scene. */
export function emblemLayout(aspect: number) {
  const wide = aspect >= 1.15
  return wide ? { cx: -0.86, cy: 0, radius: 0.62 } : { cx: 0, cy: -1.14, radius: 0.4 }
}

export function poseTarget(pose: StagePose, aspect: number): PoseTarget {
  const wide = aspect >= 1.15
  switch (pose) {
    case 'echo': {
      const state = wide
        ? echoAt(0, -0.36, 0.98, [0.42, 0.58, 0.74])
        : echoAt(0, -1.0, 0.66, [0.42, 0.58, 0.74])
      return { ...state, life: { swing: 0.55, speed: 0.32 } }
    }
    case 'gather': {
      const cy = wide ? -0.02 : -0.06
      return {
        rings: [ring(0, cy, 0.34, 0.5, 0.2), ring(0, cy, 0.4, 0.32, 0.3), ring(0, cy, 0.47, 0.18, 0.4)],
        core: { x: 0, y: cy, r: 0.0, opacity: 0 }, // the core becomes the first message bubble
        life: { swing: 0.25, speed: 0.4 },
      }
    }
    case 'clock': {
      const { cx, cy, radii } = clockLayout(aspect)
      return {
        rings: [ring(cx, cy, radii[0], 0.9), ring(cx, cy, radii[1], 0.55), ring(cx, cy, radii[2], 0.3)],
        core: { x: cx, y: cy, r: 0.035, opacity: 1 },
        life: { swing: 0, speed: 0 },
      }
    }
    case 'orbits': {
      const { cx, cy, radii, tilt } = orbitLayout(aspect)
      return {
        rings: [
          ring(cx, cy, radii[0], 0.62, tilt),
          ring(cx, cy, radii[1], 0.45, tilt),
          ring(cx, cy, radii[2], 0.3, tilt),
        ],
        core: { x: cx, y: cy, r: 0.055, opacity: 0.9 },
        life: { swing: 0, speed: 0 },
      }
    }
    case 'emblem': {
      const { cx, cy, radius } = emblemLayout(aspect)
      return {
        rings: [
          ring(cx, cy, radius, 0.55, 0.12),
          ring(cx, cy, radius * 1.12, 0.32, 0.2),
          ring(cx, cy, radius * 1.24, 0.18, 0.28),
        ],
        core: { x: cx, y: cy, r: 0, opacity: 0 },
        life: { swing: 0.12, speed: 0.25 },
      }
    }
    case 'fold': {
      const state = wide
        ? echoAt(1.12, 0.52, 0.46, [0.3, 0.42, 0.54])
        : echoAt(0.62, -1.62, 0.3, [0.3, 0.42, 0.54])
      return { ...state, life: { swing: 0.35, speed: 0.3 } }
    }
  }
}

/** Where the rings start before the opening assembles them: collapsed into the core, unlit. */
export function emptyStage(): StageState {
  const r = (): RingState => ring(0, 0, 0.01, 0)
  return { rings: [r(), r(), r()], core: { x: 0, y: 0, r: 0.01, opacity: 0 } }
}

/** Seconds for the eased gap to shrink to ~5%: the hand-off between poses. */
export const SETTLE_SECONDS = 1.6
const RATE = 3 / SETTLE_SECONDS // e^-3 ≈ 0.05

function approach(current: number, target: number, factor: number): number {
  return current + (target - current) * factor
}

/**
 * Advance the stage by `dt` seconds toward `target`. Time-based exponential easing (frame-rate
 * independent: two 8 ms steps equal one 16 ms step). `time` is the stage clock, used for the
 * idle swing. Under reduced motion the geometry jumps to the target and only opacity eases.
 */
export function stepStage(
  current: StageState,
  target: PoseTarget,
  dt: number,
  time: number,
  reducedMotion: boolean,
): StageState {
  const step = Math.max(0, Math.min(dt, 0.25))
  const k = 1 - Math.exp(-RATE * step)
  const geo = reducedMotion ? 1 : k
  const rings = current.rings.map((c, i) => {
    const t = target.rings[i] as RingState
    const swing = reducedMotion ? 0 : Math.sin(time * target.life.speed + i * 1.9) * target.life.swing
    return {
      x: approach(c.x, t.x, geo),
      y: approach(c.y, t.y, geo),
      r: approach(c.r, t.r, geo),
      tiltX: approach(c.tiltX, t.tiltX, geo),
      tiltY: approach(c.tiltY, t.tiltY + swing, geo),
      roll: approach(c.roll, t.roll, geo),
      opacity: approach(c.opacity, t.opacity, k),
    }
  }) as StageState['rings']
  return {
    rings,
    core: {
      x: approach(current.core.x, target.core.x, geo),
      y: approach(current.core.y, target.core.y, geo),
      r: approach(current.core.r, target.core.r, geo),
      opacity: approach(current.core.opacity, target.core.opacity, k),
    },
  }
}

/** Largest remaining difference to the target (ignoring idle swing): used to stop rendering. */
export function distanceToTarget(state: StageState, target: PoseTarget): number {
  let max = 0
  state.rings.forEach((c, i) => {
    const t = target.rings[i] as RingState
    for (const key of ['x', 'y', 'r', 'tiltX', 'roll', 'opacity'] as const) {
      max = Math.max(max, Math.abs(c[key] - t[key]))
    }
  })
  for (const key of ['x', 'y', 'r', 'opacity'] as const) {
    max = Math.max(max, Math.abs(state.core[key] - target.core[key]))
  }
  return max
}

/** Projected ellipse of a ring, for the SVG renderer and for placing DOM elements on a ring. */
export function projectRing(r: RingState) {
  return {
    cx: r.x,
    cy: r.y,
    rx: Math.max(0.0001, r.r * Math.abs(Math.cos(r.tiltY))),
    ry: Math.max(0.0001, r.r * Math.abs(Math.cos(r.tiltX))),
    rotate: r.roll,
  }
}
