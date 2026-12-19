/** The spiral is capped so very large totals stay readable; the hero number is always exact. */
export const MAX_TURNS = 12

/** Days of nonstop calling = turns of the spiral (each turn is 24 hours). */
export function spiralTurns(totalSeconds: number): number {
  return Math.min(Math.max(totalSeconds, 0) / 86_400, MAX_TURNS)
}
