import { describe, expect, it } from 'vitest'

import { PROTOTYPE_STORY } from '../stories/definitions'
import { synthetic2025, synthetic2026, withMetrics } from '../test/fixtures'
import { plan } from './plan'
import type { InnerCircleData } from '../scenes/InnerCircle'
import type { FaceTimeData } from '../scenes/FaceTimeEra'
import type { YearInNumbersData } from '../scenes/YearInNumbers'

const scene = <D,>(p: ReturnType<typeof plan>, id: string) => p.scenes.find((s) => s.definition.id === id)?.data as D | undefined
const skippedIds = (p: ReturnType<typeof plan>) => Object.fromEntries(p.skipped.map((s) => [s.id, s.reason]))

describe('coverage-aware planning', () => {
  it('plays all six scenes on the complete synthetic years', () => {
    expect(plan(synthetic2026, PROTOTYPE_STORY).scenes).toHaveLength(6)
    expect(plan(synthetic2025, PROTOTYPE_STORY).scenes).toHaveLength(6)
  })

  it('Messages unavailable: its scenes are skipped with a reason, never shown as zero', () => {
    const input = withMetrics(synthetic2026, (i) => {
      i.metrics.messages = null
      i.metrics.people = null
      i.metrics.streak = null
      i.coverage.unavailable = { 'messages.volume': 'permission_denied', 'contacts.ranking': 'permission_denied' }
    })
    const p = plan(input, PROTOTYPE_STORY)
    expect(skippedIds(p)).toMatchObject({
      'year-of-conversations': 'source-unavailable',
      'inner-circle': 'source-unavailable',
      'year-in-numbers': 'source-unavailable',
    })
    expect(p.skipped.find((s) => s.id === 'year-of-conversations')?.detail).toBe('Messages is not allowed by macOS')
    expect(JSON.stringify(p.scenes.map((s) => s.data))).not.toMatch(/"total":0/)
  })

  it('FaceTime unavailable skips only the FaceTime scene, and says why', () => {
    const input = withMetrics(synthetic2026, (i) => {
      i.metrics.facetime = null
      i.coverage.unavailable = { 'facetime.duration': 'disabled' }
    })
    const p = plan(input, PROTOTYPE_STORY)
    expect(p.skipped).toEqual([{ id: 'facetime-era', reason: 'source-unavailable', detail: 'FaceTime history is turned off' }])
    expect(scene<YearInNumbersData>(p, 'year-in-numbers')?.facetime).toBeNull()
  })

  it('a missing busiest hour leaves the line out instead of inventing one', () => {
    const input = withMetrics(synthetic2026, (i) => {
      i.metrics.activity = null
    })
    expect(scene<YearInNumbersData>(plan(input, PROTOTYPE_STORY), 'year-in-numbers')?.peakHour).toBeNull()
  })

  it('text-based personalities need content consent: they are not chosen when it is off', () => {
    const candidates = synthetic2026.metrics.archetype.candidates
    for (const id of ['storyteller', 'minimalist', 'comedian']) {
      expect(candidates.find((c) => c.id === id)).toMatchObject({ status: 'needs_text_consent', value: null })
    }
    expect(synthetic2026.metrics.text).toBeNull()
  })

  it('the opening carries the notices and source states for "About this recap"', () => {
    const data = scene<{ notices: unknown[]; sources: { category: string }[] }>(plan(synthetic2026, PROTOTYPE_STORY), 'echo-begins')
    expect(data?.notices).toEqual(synthetic2026.coverage.notices)
    expect(data?.sources.map((s) => s.category)).toEqual(['messages', 'facetime', 'phone', 'contacts', 'message_content'])
  })
})

describe('contact privacy in the plan', () => {
  it('the display preference reaches every scene that names a person', () => {
    const p = plan(synthetic2026, PROTOTYPE_STORY, { contactDisplay: 'anonymous' })
    const circle = scene<InnerCircleData>(p, 'inner-circle')
    expect(circle?.top.map((c) => c.label.text)).toEqual(['Contact A', 'Contact B', 'Contact C', 'Contact D', 'Contact E'])
    expect(scene<FaceTimeData>(p, 'facetime-era')?.longestWith.text).toMatch(/^Contact [A-Z]+$/)
    const summary = scene<YearInNumbersData>(p, 'year-in-numbers')
    expect(summary?.topContact?.label.text).toBe('Contact A')
    expect(summary?.streak?.label.text).toBe('Contact A') // the same person, the same letter
    // Screen-reader sentences use the same labels: no name appears anywhere.
    const names = (synthetic2026.metrics.people?.top ?? []).map((c) => c.display_name as string)
    const spoken = p.scenes.map((s) => s.definition.describe(s.data)).join(' ')
    for (const name of names) expect(spoken).not.toContain(name)
  })

  it('first names and initials follow the preference', () => {
    const first = scene<InnerCircleData>(plan(synthetic2026, PROTOTYPE_STORY, { contactDisplay: 'first' }), 'inner-circle')
    expect(first?.top[0]?.label.text).toBe('Sasha')
    const initials = scene<InnerCircleData>(plan(synthetic2026, PROTOTYPE_STORY, { contactDisplay: 'initials' }), 'inner-circle')
    expect(initials?.top[0]?.label.text).toBe('S. I.')
  })

  it('a hidden identity never reaches a scene, a description or an export label', () => {
    const name = synthetic2026.metrics.people?.top[0]?.display_name as string
    const input = withMetrics(synthetic2026, (i) => {
      const top = i.metrics.people?.top[0]
      if (top) Object.assign(top, { contact_id: null, display_name: null, visibility: 'identity_hidden', messages_sent: null, messages_received: null })
      if (i.metrics.streak) Object.assign(i.metrics.streak, { contact_id: null, display_name: null, visibility: 'identity_hidden', start: null, end: null })
      Object.assign(i.metrics.facetime?.longest_call ?? {}, { contact_id: null, contact_name: null, contact_visibility: 'identity_hidden' })
    })
    const p = plan(input, PROTOTYPE_STORY)
    const circle = scene<InnerCircleData>(p, 'inner-circle')
    expect(circle?.top[0]?.label).toEqual({ text: 'A hidden person', initial: null, kind: 'hidden' })
    expect(circle?.top[1]?.label).toMatchObject({ kind: 'name', text: circle?.top[1]?.display_name }) // others unaffected
    const everything = JSON.stringify(p.scenes.map((s) => [s.data, s.definition.describe(s.data)]))
    expect(everything).not.toContain(name)
    const summary = scene<YearInNumbersData>(p, 'year-in-numbers')
    expect(Object.values(summary?.streak?.everyMode ?? {}).every((l) => l.text === 'A hidden person')).toBe(true)
  })

  it('a person excluded from rankings is never the summary’s top contact', () => {
    const input = withMetrics(synthetic2026, (i) => {
      const top = i.metrics.people?.top[0]
      if (top) Object.assign(top, { contact_id: null, display_name: null, visibility: 'excluded' })
    })
    const summary = scene<YearInNumbersData>(plan(input, PROTOTYPE_STORY), 'year-in-numbers')
    expect(summary?.topContact?.label.kind).not.toBe('excluded')
  })
})
