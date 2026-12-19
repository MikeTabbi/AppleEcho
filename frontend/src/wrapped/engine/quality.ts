import { createContext, use } from 'react'

/**
 * Adaptive rendering quality (docs/WRAPPED_ARCHITECTURE.md, "Budgets and adaptation").
 * Tier 0 is full quality. When the 95th-percentile frame time over a rolling window misses the
 * 60 fps budget, the tier steps down: pixel ratio first, then particle counts. Hysteresis stops it
 * oscillating: stepping back up needs a clearly healthy window, and at least 4 s between changes.
 */

export const TIERS = [
  { maxDpr: 2, particles: 1 },
  { maxDpr: 1.5, particles: 0.75 },
  { maxDpr: 1.25, particles: 0.5 },
  { maxDpr: 1, particles: 0.35 },
] as const

export type Tier = 0 | 1 | 2 | 3

const WINDOW = 120 // frames
const DOWN_MS = 20 // p95 above this misses 60 fps (16.7 ms) with some tolerance
const UP_MS = 12 // p95 below this is comfortably inside the budget
const COOLDOWN_MS = 4000

export function percentile(values: readonly number[], p: number): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[index] ?? 0
}

export interface QualityMonitor {
  /** Feed one frame interval in milliseconds; returns the new tier when it changes, else null. */
  sample: (frameMs: number, nowMs: number) => Tier | null
  tier: () => Tier
  reset: () => void
}

export function createQualityMonitor(initial: Tier = 0): QualityMonitor {
  let tier: Tier = initial
  let samples: number[] = []
  let lastChange = -Infinity
  return {
    tier: () => tier,
    reset: () => {
      samples = []
    },
    sample(frameMs, nowMs) {
      // Intervals over 100 ms are pauses (a hidden tab, a debugger), not slow frames.
      if (frameMs <= 0 || frameMs > 100) return null
      samples.push(frameMs)
      if (samples.length < WINDOW) return null
      const p95 = percentile(samples, 95)
      samples = []
      if (nowMs - lastChange < COOLDOWN_MS) return null
      if (p95 > DOWN_MS && tier < 3) {
        tier = (tier + 1) as Tier
        lastChange = nowMs
        return tier
      }
      if (p95 < UP_MS && tier > 0) {
        tier = (tier - 1) as Tier
        lastChange = nowMs
        return tier
      }
      return null
    },
  }
}

export const QualityContext = createContext<Tier>(0)

export function useQuality() {
  const tier = use(QualityContext)
  return { tier, ...TIERS[tier] }
}
