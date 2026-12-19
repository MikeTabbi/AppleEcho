import type { WrappedInput } from '../engine/types'
import input2025 from './wrapped-2025.synthetic.json'
import input2026 from './wrapped-2026.synthetic.json'

/** Saved GET /api/wrapped/{year} output for the synthetic dataset. A backend test keeps these
 * equal to the metric functions, so frontend tests run on real computed values. */
export const synthetic2026 = input2026 as WrappedInput
export const synthetic2025 = input2025 as WrappedInput

export function withMetrics(base: WrappedInput, patch: (input: WrappedInput) => void): WrappedInput {
  const copy = structuredClone(base)
  patch(copy)
  return copy
}
