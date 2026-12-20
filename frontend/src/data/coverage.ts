import type { Completeness, CoverageNotice, DataCategory, SourceCoverage, SourceStatus } from '../wrapped/engine/types'

/**
 * Coverage wording, shared by the "About this recap" panel (CoverageDetails.tsx) and settings (docs/DATA_COVERAGE.md).
 *
 * The rule this module exists for: an observed date range is not proof of completeness, and a
 * missing statistic is never shown as zero. Every message here describes what is on this Mac.
 */

export const CATEGORY_NAMES: Record<DataCategory, string> = {
  messages: 'Messages',
  facetime: 'FaceTime',
  phone: 'Phone calls',
  contacts: 'Contacts',
  message_content: 'Message-content analytics',
}

export const STATUS_TEXT: Record<SourceStatus, string> = {
  available: 'Available',
  partial: 'Partly available',
  unavailable: 'Not found',
  unsupported: 'Unsupported format',
  permission_denied: 'Not allowed by macOS',
  disabled: 'Turned off',
  error: 'Could not be read',
  not_implemented: 'Arrives in a later phase',
}

/** Things a source is known not to record (the API's `known_missing` codes). */
export const KNOWN_MISSING_TEXT: Record<string, string> = {
  reactions: 'reactions',
  edits_and_unsends: 'edits and unsends',
  group_facetime_participants: 'everyone in a group FaceTime call',
  contact_photos: 'contact photos',
}

export const missingText = (code: string) => KNOWN_MISSING_TEXT[code] ?? code.replaceAll('_', ' ')

export const COMPLETENESS_TEXT: Record<Completeness, string> = {
  complete: 'Complete (synthetic data is generated whole)',
  partial: 'Some records are known to be missing',
  unknown: 'Full-year coverage is unverified',
}

/** Is this status one whose records the recap could use? */
export const isUsable = (status: SourceStatus) => status === 'available' || status === 'partial'

export const STORY_NAMES: Record<string, string> = {
  'echo-begins': 'Your Echo Begins',
  'year-of-conversations': 'A Year of Conversations',
  'facetime-era': 'Your FaceTime Era',
  'inner-circle': 'Your Inner Circle',
  'communication-personality': 'Your Communication Personality',
  'year-in-numbers': 'Year in numbers',
}

export function observedRange(source: SourceCoverage): string | null {
  if (!source.earliest_local || !source.latest_local) return null
  const day = (iso: string) => iso.slice(0, 10)
  return `Records observed from ${day(source.earliest_local)} to ${day(source.latest_local)}`
}

/** The one-line notice for the opening scene: the most important thing, or nothing. */
export function headlineNotice(notices: readonly CoverageNotice[]): CoverageNotice | null {
  return notices.find((n) => n.severity === 'caution') ?? notices[0] ?? null
}
