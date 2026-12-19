import type { Transition } from 'motion/react'

/**
 * Motion tokens: the single source for every duration, curve and spring in AppleEcho.
 * docs/MOTION_DESIGN.md explains when to use each one. Durations are in seconds.
 */
export const duration = {
  instant: 0.1, // state echoes: focus rings, toggles
  quick: 0.2, // hover and press feedback
  base: 0.35, // most UI transitions
  gentle: 0.6, // panels, reveals of supporting content
  slow: 0.9, // theme colour transitions, scene-level fades
  cinematic: 1.4, // hero reveals, number count-ups
  epic: 2.4, // opening sequences, particle assembly
  ambient: 28, // one leg of the background light drift
} as const

export type DurationName = keyof typeof duration

export type CubicBezier = readonly [number, number, number, number]

export const ease = {
  standard: [0.2, 0, 0, 1], // UI state changes
  enter: [0.16, 1, 0.3, 1], // arrivals: quick start, long settle
  exit: [0.7, 0, 0.84, 0], // departures: accelerate away
  ripple: [0.22, 1, 0.36, 1], // echoes spreading outward
  inOut: [0.65, 0, 0.35, 1], // camera moves, morphs, colour shifts
  linear: [0, 0, 1, 1], // loops only
} as const satisfies Record<string, CubicBezier>

export type EaseName = keyof typeof ease

export const spring = {
  press: { type: 'spring', visualDuration: 0.18, bounce: 0.3 },
  snappy: { type: 'spring', visualDuration: 0.3, bounce: 0.15 },
  gentle: { type: 'spring', visualDuration: 0.6, bounce: 0.1 },
  bouncy: { type: 'spring', visualDuration: 0.5, bounce: 0.35 },
  float: { type: 'spring', visualDuration: 1.2, bounce: 0.05 },
} as const satisfies Record<string, Transition>

export type SpringName = keyof typeof spring

export const springUsage: Record<SpringName, string> = {
  press: 'Glass controls answering a press',
  snappy: 'Toggles, selections, small layout shifts',
  gentle: 'Panels, shared-element moves, overlays',
  bouncy: 'Playful arrivals: bubbles, orbs, stickers',
  float: 'Floating objects settling into place',
}
