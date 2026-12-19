import { formatCount, formatHours, formatPercent } from '../../engine/format'
import type { ArchetypeCandidate, ArchetypeId } from '../../engine/types'

/** One playful, non-diagnostic line per archetype. It describes counting, never character. */
export const ARCHETYPE_LINES: Record<ArchetypeId, string> = {
  facetimer: 'When you caught up, you liked to see faces.',
  night_owl: 'Your messages kept going long after dark.',
  social_butterfly: 'Your conversations reached a lot of different people.',
  loyalist: 'Most of your messages went to a small, steady circle.',
  double_texter: 'You often added one more thought before anyone replied.',
  storyteller: 'Your messages tended to run long.',
  minimalist: 'You kept your messages short.',
  comedian: 'There was a lot of laughter in what you sent.',
}

/** "155.3 hours", "32 people", "14.0%": a candidate's value in its own unit. */
export function formatArchetypeValue(candidate: Pick<ArchetypeCandidate, 'unit'>, value: number): string {
  switch (candidate.unit) {
    case 'share':
      return formatPercent(value)
    case 'hours':
      return `${formatHours(value * 3600)} hours`
    case 'people':
      return `${formatCount(value)} people`
    case 'characters':
      return `${formatCount(value)} characters`
  }
}

/** "1.49 times the threshold" or, for a ceiling rule, "well under the limit". */
export function strengthPhrase(candidate: ArchetypeCandidate): string {
  if (candidate.strength === null) return ''
  return `${candidate.strength.toFixed(2)}× the threshold`
}

export const DISCLAIMER = 'A playful label from simple counting rules, not a personality assessment.'
