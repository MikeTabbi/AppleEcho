import type { ComponentType } from 'react'

import type { ThemeId } from '../../design/themes/types'
import type { MotionValue } from 'motion/react'

/*
 * The Wrapped data contract: mirrors backend/src/appleecho/metrics/wrapped.py (GET /api/wrapped/{year}).
 * A metric that could not be computed is null, never zero or a guess.
 */

export type ArchetypeId =
  | 'night_owl'
  | 'storyteller'
  | 'facetimer'
  | 'social_butterfly'
  | 'minimalist'
  | 'loyalist'
  | 'comedian'
  | 'double_texter'

export interface ArchetypeCandidate {
  id: ArchetypeId
  name: string
  metric: string
  rule: string
  unit: 'share' | 'hours' | 'people' | 'characters'
  threshold: number
  ceiling: boolean
  status: 'eligible' | 'below_threshold' | 'needs_text_consent' | 'missing_metric'
  value: number | null
  strength: number | null
}

export interface Comparison {
  unit: 'day' | 'work_week' | 'film'
  value: number
  exact_ratio: number
  label: string
  phrase: string
}

export interface ContactDetail {
  contact_id: number
  rank: number
  display_name: string
  messages_sent: number
  messages_received: number
  messages_total: number
  share_of_direct: number
  facetime_calls: number
  facetime_seconds: number
  phone_calls: number
  phone_seconds: number
  days_in_touch: number
  longest_streak_days: number
  busiest_month: number
}

export interface FaceTimeSummary {
  calls: number
  total_seconds: number
  unanswered: number
  by_kind: Record<'facetime_video' | 'facetime_audio', { calls: number; seconds: number }>
  longest_call: {
    call_id: number
    duration_seconds: number
    started_local: string
    kind: 'facetime_video' | 'facetime_audio'
    direction: 'incoming' | 'outgoing'
    contact_id: number | null
    contact_name: string | null
  }
  comparison: Comparison | null
}

export interface WrappedInput {
  year: number
  provenance: {
    source: 'synthetic' | 'apple-local'
    is_synthetic: boolean
    fingerprint: string | null
    timezone: string
    years_available: number[]
  }
  coverage: {
    first_event_local: string
    last_event_local: string
    days_in_year: number
    days_with_events: number
    longest_gap_days: number
    text_analytics_enabled: boolean
    note_required: boolean
  }
  metrics: {
    messages: { total: number; sent: number; received: number; by_service: Record<string, number> }
    facetime: FaceTimeSummary | null
    people: {
      direct_messages: number
      two_way_count: number
      top3_share: number
      top: ContactDetail[]
    }
    streak: { contact_id: number; display_name: string; days: number; start: string; end: string } | null
    activity: {
      messages_by_hour: number[]
      calls_by_hour: number[]
      by_hour: number[]
      peak_hour: number
      night_share: number
    }
    double_text_share: number | null
    archetype: { winner: ArchetypeId | null; candidates: ArchetypeCandidate[] }
  }
}

/* ── Story definitions ─────────────────────────────────────────────────────────────────────── */

export type StoryId =
  | 'echo-begins'
  | 'year-of-conversations'
  | 'facetime-era'
  | 'inner-circle'
  | 'communication-personality'
  | 'year-in-numbers'

export type StoryCategory = 'opening' | 'volume' | 'calls' | 'people' | 'identity' | 'summary'

export type SkipReason = 'missing-metric' | 'below-threshold' | 'needs-text-consent' | 'user-hidden'

export type Eligibility<D> = { ok: true; data: D } | { ok: false; reason: SkipReason; detail: string }

/** Where the persistent echo stage settles while a scene plays (see stage/rings.ts). */
export type StagePose = 'echo' | 'gather' | 'clock' | 'orbits' | 'emblem' | 'fold'

/** What the player gives every scene. Scenes present data; they never fetch or compute it. */
export interface SceneProps<D> {
  data: D
  /** Seconds since this visit of the scene began. Pauses with the player; resets on revisit. */
  time: MotionValue<number>
  /** Total length of the scene's sequence plus hold, in seconds. */
  duration: number
  reducedMotion: boolean
  /** Deterministic seed for layouts (particles, positions), derived from the year and story id. */
  seed: number
  year: number
}

export interface InteractionSpec {
  id: string
  label: string
  /** Every interaction in the prototype pauses playback while it is open. */
  pauses: 'interaction' | 'overlay'
}

export interface StoryDefinition<D = unknown> {
  id: StoryId
  category: StoryCategory
  order: number
  /** Metric paths the scene needs, for the debug panel and docs. */
  requires: readonly string[]
  eligible: (input: WrappedInput) => Eligibility<D>
  title: (data: D) => string
  narrative: (data: D) => string
  /** Screen-reader sentence with the real values. */
  describe: (data: D) => string
  scene: ComponentType<SceneProps<D>>
  theme: ThemeId | ((data: D) => ThemeId)
  stage: StagePose
  /** Seconds of choreographed sequence, then seconds of hold before autoplay advances. */
  duration: { sequence: number; hold: number }
  interactions: readonly InteractionSpec[]
  accessibility: { reduced: string; fallback2d: boolean }
  /** Export compositions arrive in Phase 6; the prototype only previews the summary. */
  export: { preview: boolean } | null
}

export interface PlannedScene {
  definition: StoryDefinition
  data: unknown
  theme: ThemeId
  seed: number
  duration: number
}

export interface StoryPlan {
  year: number
  scenes: PlannedScene[]
  skipped: { id: StoryId; reason: SkipReason; detail: string }[]
}
