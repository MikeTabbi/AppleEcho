import type { ThemeId } from '../../design/themes/types'
import { refFromPerson } from '../../privacy/contacts'
import {
  formatCount,
  formatDuration,
  formatHour,
  formatHours,
  formatPercent,
} from '../engine/format'
import type { ArchetypeId, StoryDefinition, WrappedInput, PlanContext } from '../engine/types'
import { type ConversationsData, Conversations } from '../scenes/conversations/Conversations'
import { type EchoBeginsData, EchoBegins, OPENING_LINE } from '../scenes/EchoBegins'
import { type FaceTimeData, FaceTimeEra } from '../scenes/FaceTimeEra'
import { type InnerCircleData, InnerCircle } from '../scenes/InnerCircle'
import { formatArchetypeValue } from '../scenes/personality/copy'
import { type PersonalityData, Personality } from '../scenes/personality/Personality'
import { CLOSING_LINE, type YearInNumbersData, YearInNumbers } from '../scenes/YearInNumbers'

/**
 * The Phase 2 story: six scenes, each described by data (docs/WRAPPED_ARCHITECTURE.md). Adding a
 * scene means adding a definition here; the engine and player need no change.
 * `eligible` returns exactly the data the scene may show, so a scene cannot render a statistic
 * that was not checked. A statistic the API marks unavailable skips the scene with the reason
 * `source-unavailable`; it is never shown as zero.
 */

type Reason = 'missing-metric' | 'below-threshold' | 'needs-text-consent' | 'source-unavailable'
const skip = (reason: Reason, detail: string) => ({ ok: false, reason, detail }) as const

/** Why a metric group is missing, in words, when its source is unavailable. */
function unavailable(input: WrappedInput, group: string, what: string): string | null {
  const status = input.coverage.unavailable[group]
  if (!status) return null
  const why: Record<string, string> = {
    disabled: 'is turned off',
    permission_denied: 'is not allowed by macOS',
    unavailable: 'was not found on this Mac',
    unsupported: 'is in a format AppleEcho does not support yet',
    error: 'could not be read',
    not_implemented: 'arrives in a later phase',
  }
  return `${what} ${why[status] ?? 'is unavailable'}`
}

export const echoBegins: StoryDefinition<EchoBeginsData> = {
  id: 'echo-begins',
  category: 'opening',
  order: 10,
  requires: ['coverage'],
  eligible: (input) =>
    input.coverage.days_with_events > 0
      ? {
          ok: true,
          data: {
            year: input.year,
            isSynthetic: input.provenance.is_synthetic,
            notices: input.coverage.notices,
            sources: input.coverage.sources,
            completeness: input.coverage.completeness,
          },
        }
      : skip('missing-metric', 'The year has no events'),
  title: () => 'Your Echo Begins',
  narrative: () => OPENING_LINE,
  describe: (d) => `AppleEcho Wrapped, ${d.year}. ${OPENING_LINE} Press Begin to start.`,
  scene: EchoBegins,
  theme: 'echo-aurora',
  stage: 'echo',
  duration: { sequence: 6.5, hold: 3.5 },
  interactions: [
    { id: 'begin', label: 'Begin', pauses: 'interaction' },
    { id: 'coverage', label: 'About this recap', pauses: 'overlay' },
  ],
  accessibility: { reduced: 'Static object; the year, line and button fade in.', fallback2d: true },
  export: null,
}

export const yearOfConversations: StoryDefinition<ConversationsData> = {
  id: 'year-of-conversations',
  category: 'volume',
  order: 20,
  requires: ['messages.total', 'messages.sent', 'messages.received'],
  eligible: (input) => {
    const messages = input.metrics.messages
    if (!messages) return skip('source-unavailable', unavailable(input, 'messages.volume', 'Messages') ?? 'Messages are unavailable')
    return messages.total > 0
      ? { ok: true, data: { total: messages.total, sent: messages.sent, received: messages.received } }
      : skip('below-threshold', 'No messages in the year')
  },
  title: () => 'A Year of Conversations',
  narrative: () => 'messages, back and forth.',
  describe: (d) =>
    `You exchanged ${formatCount(d.total)} messages: ${formatCount(d.sent)} sent (${formatPercent(d.sent / d.total)}) and ${formatCount(d.received)} received (${formatPercent(d.received / d.total)}).`,
  scene: Conversations,
  theme: 'echo-aurora',
  stage: 'gather',
  duration: { sequence: 8.5, hold: 4 },
  interactions: [{ id: 'breakdown', label: 'Sent and received', pauses: 'interaction' }],
  accessibility: { reduced: 'A still ring of particles; the number fades in.', fallback2d: true },
  export: null,
}

export const faceTimeEra: StoryDefinition<FaceTimeData> = {
  id: 'facetime-era',
  category: 'calls',
  order: 30,
  requires: ['facetime.calls', 'facetime.total_seconds', 'facetime.longest_call'],
  eligible: (input, context) => {
    const facetime = input.metrics.facetime
    if (!facetime) {
      const why = unavailable(input, 'facetime.duration', 'FaceTime history')
      return why ? skip('source-unavailable', why) : skip('missing-metric', 'No answered FaceTime calls')
    }
    if (facetime.calls === 0) return skip('missing-metric', 'No answered FaceTime calls')
    const call = facetime.longest_call
    const longestWith = context.contact({ contactId: call.contact_id, name: call.contact_name, visibility: call.contact_visibility })
    return { ok: true, data: { ...facetime, longestWith } }
  },
  title: () => 'Your FaceTime Era',
  narrative: (d) => `on FaceTime, across ${formatCount(d.calls)} answered calls.`,
  describe: (d) =>
    `You spent ${formatHours(d.total_seconds)} hours on FaceTime (${formatDuration(d.total_seconds)}) across ${formatCount(d.calls)} answered calls${d.comparison ? `, about ${d.comparison.label} ${d.comparison.phrase}` : ''}. Your longest call lasted ${formatDuration(d.longest_call.duration_seconds)}.`,
  scene: FaceTimeEra,
  theme: 'emerald-flow',
  stage: 'clock',
  duration: { sequence: 8.5, hold: 4.5 },
  interactions: [
    { id: 'by-kind', label: 'Video and audio', pauses: 'interaction' },
    { id: 'longest', label: 'Longest call', pauses: 'interaction' },
  ],
  accessibility: { reduced: 'A still dial with the spiral drawn and the final values.', fallback2d: true },
  export: null,
}

export const innerCircle: StoryDefinition<InnerCircleData> = {
  id: 'inner-circle',
  category: 'people',
  order: 40,
  requires: ['contacts.top'],
  eligible: (input, context) => {
    const people = input.metrics.people
    if (!people) return skip('source-unavailable', unavailable(input, 'contacts.ranking', 'Messages') ?? 'Messages are unavailable')
    const top = people.top
    // A hidden identity withholds the split, so it still counts as a person in the circle.
    const twoWay = top.filter((c) => c.visibility === 'identity_hidden' || ((c.messages_sent ?? 0) > 0 && (c.messages_received ?? 0) > 0))
    if (twoWay.length < 3) return skip('below-threshold', 'Fewer than 3 people with two-way conversations')
    return {
      ok: true,
      data: {
        top: top.slice(0, 5).map((c) => ({ ...c, label: context.contact(refFromPerson(c)) })),
        daysInYear: input.coverage.days_in_year,
      },
    }
  },
  title: () => 'Your Inner Circle',
  narrative: () => 'The five people you messaged most.',
  describe: (d) =>
    `Your most messaged people: ${d.top.map((c) => `${c.rank}, ${c.label.text}, ${formatCount(c.messages_total)} messages`).join('; ')}. Select a person for details.`,
  scene: InnerCircle,
  theme: 'prism',
  stage: 'orbits',
  duration: { sequence: 7.5, hold: 5 },
  interactions: [{ id: 'contact', label: 'Contact details', pauses: 'overlay' }],
  accessibility: { reduced: 'A still ranked arrangement on the orbits.', fallback2d: true },
  export: null,
}

/** Each archetype has its own environment; this is its default theme (the user may override). */
export const ARCHETYPE_THEMES: Record<ArchetypeId, ThemeId> = {
  night_owl: 'midnight-echo',
  storyteller: 'solar-echo',
  facetimer: 'solar-echo',
  social_butterfly: 'prism',
  minimalist: 'frost',
  loyalist: 'emerald-flow',
  comedian: 'solar-echo',
  double_texter: 'echo-aurora',
}

/** The personality scene's data, also used by the Design Lab gallery. */
export function personalityData(input: WrappedInput): PersonalityData | null {
  const { archetype, activity, people } = input.metrics
  const winner = archetype.candidates.find((c) => c.id === archetype.winner)
  if (!winner) return null
  return {
    winner,
    runnersUp: archetype.candidates.filter((c) => c.status === 'eligible' && c.id !== winner.id),
    candidates: archetype.candidates,
    textAnalyticsEnabled: input.coverage.text_analytics_enabled,
    context: {
      byHour: activity?.by_hour ?? null,
      peakHour: activity?.peak_hour ?? null,
      twoWayCount: people?.two_way_count ?? null,
      topShares: (people?.top ?? []).slice(0, 3).flatMap((c) => (c.share_of_direct === null ? [] : [c.share_of_direct])),
      medianLength: input.metrics.text?.median_sent_length ?? null,
      laughterShare: input.metrics.text?.laughter_share ?? null,
      doubleTextShare: input.metrics.double_text_share,
    },
  }
}

export const communicationPersonality: StoryDefinition<PersonalityData> = {
  id: 'communication-personality',
  category: 'identity',
  order: 50,
  requires: ['archetype'],
  eligible: (input) => {
    const data = personalityData(input)
    return data ? { ok: true, data } : skip('below-threshold', 'No archetype cleared its threshold')
  },
  title: (d) => d.winner.name,
  narrative: (d) => d.winner.rule,
  describe: (d) =>
    `Your communication personality: ${d.winner.name}. ${d.winner.rule}${d.winner.value !== null ? ` Yours: ${formatArchetypeValue(d.winner, d.winner.value)}.` : ''}${d.context.peakHour !== null ? ` Busiest hour: ${formatHour(d.context.peakHour)}.` : ''} A playful label from simple counting rules, not a personality assessment.`,
  scene: Personality,
  theme: (d) => ARCHETYPE_THEMES[d.winner.id],
  stage: 'emblem',
  duration: { sequence: 6.5, hold: 6 },
  interactions: [{ id: 'rules', label: 'Every rule', pauses: 'overlay' }],
  accessibility: { reduced: 'The environment appears still; the text fades in.', fallback2d: true },
  export: null,
}

export function summaryData(input: WrappedInput, context: PlanContext): YearInNumbersData | null {
  const { messages, facetime, people, streak, activity, archetype } = input.metrics
  if (!messages) return null
  // The top person is shown only when the API sent them as a visible or anonymisable person.
  const top = people?.top.find((c) => c.visibility !== 'excluded')
  const streakRef = streak ? { contactId: streak.contact_id, name: streak.display_name, visibility: streak.visibility } : null
  return {
    year: input.year,
    isSynthetic: input.provenance.is_synthetic,
    messages: { total: messages.total, sent: messages.sent, received: messages.received },
    facetime: facetime
      ? { seconds: facetime.total_seconds, calls: facetime.calls, longestSeconds: facetime.longest_call.duration_seconds }
      : null,
    topContact: top
      ? { label: context.contact(refFromPerson(top)), everyMode: context.contactInEveryMode(refFromPerson(top)), messages: top.messages_total }
      : null,
    streak:
      streak && streakRef && streak.days >= 7
        ? {
            days: streak.days,
            label: context.contact(streakRef),
            everyMode: context.contactInEveryMode(streakRef),
            start: streak.start,
            end: streak.end,
          }
        : null,
    peakHour: activity?.peak_hour ?? null,
    archetype: archetype.candidates.find((c) => c.id === archetype.winner)?.name ?? null,
  }
}

export const yearInNumbers: StoryDefinition<YearInNumbersData> = {
  id: 'year-in-numbers',
  category: 'summary',
  order: 60,
  requires: ['messages.total', 'activity.peak_hour'],
  eligible: (input, context) => {
    if (!input.metrics.messages)
      return skip('source-unavailable', unavailable(input, 'messages.volume', 'Messages') ?? 'Messages are unavailable')
    const data = summaryData(input, context)
    return data && data.messages.total > 0 ? { ok: true, data } : skip('missing-metric', 'Nothing to summarise')
  },
  title: (d) => `${d.year} in numbers`,
  narrative: () => CLOSING_LINE,
  describe: (d) =>
    [
      `Your ${d.year} in numbers: ${formatCount(d.messages.total)} messages exchanged.`,
      d.facetime ? `${formatHours(d.facetime.seconds)} hours on FaceTime.` : '',
      d.streak ? `A ${d.streak.days}-day streak with ${d.streak.label.text}.` : '',
      d.topContact ? `Most messages with ${d.topContact.label.text}.` : '',
      d.peakHour !== null ? `Busiest hour: ${formatHour(d.peakHour)}.` : '',
      d.archetype ? `Personality: ${d.archetype}.` : '',
      CLOSING_LINE,
    ]
      .filter(Boolean)
      .join(' '),
  scene: YearInNumbers,
  theme: 'midnight-echo',
  stage: 'fold',
  duration: { sequence: 6.5, hold: 0 },
  interactions: [{ id: 'export-preview', label: 'Export preview', pauses: 'overlay' }],
  accessibility: { reduced: 'The summary fades in, already assembled.', fallback2d: true },
  export: { preview: true },
}

/** Erase a definition's data type for the engine, which treats every story the same way. */
const erase = <D,>(definition: StoryDefinition<D>) => definition as unknown as StoryDefinition

export const PROTOTYPE_STORY: readonly StoryDefinition[] = [
  erase(echoBegins),
  erase(yearOfConversations),
  erase(faceTimeEra),
  erase(innerCircle),
  erase(communicationPersonality),
  erase(yearInNumbers),
]
