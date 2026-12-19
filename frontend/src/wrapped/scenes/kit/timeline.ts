import { cubicBezier, type MotionValue, useTransform } from 'motion/react'

import { ease } from '../../../design/motion/tokens'

/**
 * Scene timelines are pure functions of the scene clock (`time`, seconds into this visit).
 * Pausing the player freezes the clock, so every beat freezes with it; a revisit resets the clock,
 * so every beat restarts from its first frame. Nothing here owns a timer.
 */

export type Curve = (x: number) => number

export const curves = {
  enter: cubicBezier(...ease.enter),
  exit: cubicBezier(...ease.exit),
  standard: cubicBezier(...ease.standard),
  ripple: cubicBezier(...ease.ripple),
  inOut: cubicBezier(...ease.inOut),
  linear: (x: number) => x,
} satisfies Record<string, Curve>

/** 0 before `start`, 1 after `start + length`, eased in between. */
export function beat(t: number, start: number, length: number, curve: Curve = curves.enter): number {
  if (t <= start) return 0
  if (length <= 0 || t >= start + length) return 1
  return curve((t - start) / length)
}

/**
 * A damped spring as a pure curve of progress (no state), so playful arrivals stay replayable.
 * `bounce` 0.35 overshoots by about 8%, like the `bouncy` token.
 */
export function springCurve(bounce = 0.35): Curve {
  const zeta = Math.max(0.05, 1 - bounce * 1.05)
  const omega = 9
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    const t = x * 1.1
    const decay = Math.exp(-zeta * omega * t)
    const wd = omega * Math.sqrt(1 - zeta * zeta)
    return 1 - decay * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t))
  }
}

export function useBeat(
  time: MotionValue<number>,
  start: number,
  length: number,
  curve: Curve = curves.enter,
): MotionValue<number> {
  return useTransform(time, (t) => beat(t, start, length, curve))
}

/** Calm twin of every reveal: opacity only, over a short fade (MOTION_DESIGN.md, reduced motion). */
export const REDUCED_FADE = 0.5

export interface RevealOptions {
  y?: number
  x?: number
  scale?: number
  curve?: Curve
}

/** Opacity and transform for an element that arrives at `start`. */
export function useReveal(
  time: MotionValue<number>,
  start: number,
  length: number,
  reduced: boolean,
  { y = 24, x = 0, scale = 1, curve = curves.enter }: RevealOptions = {},
) {
  const p = useTransform(time, (t) =>
    reduced ? beat(t, start, REDUCED_FADE, curves.standard) : beat(t, start, length, curve),
  )
  const opacity = useTransform(p, (v) => Math.min(1, v * 1.4))
  const ty = useTransform(p, (v) => (reduced ? 0 : (1 - v) * y))
  const tx = useTransform(p, (v) => (reduced ? 0 : (1 - v) * x))
  const s = useTransform(p, (v) => (reduced ? 1 : scale + (1 - scale) * v))
  return { opacity, y: ty, x: tx, scale: s }
}
