import { describe, expect, it } from 'vitest'

import { PROTOTYPE_STORY } from '../stories/definitions'
import { synthetic2025, synthetic2026, withMetrics } from '../test/fixtures'
import { plan } from './plan'
import { sceneSeed } from './seed'

describe('story engine plan()', () => {
  it('plays all six scenes for the synthetic 2026 year, in story order', () => {
    const p = plan(synthetic2026, PROTOTYPE_STORY)
    expect(p.scenes.map((s) => s.definition.id)).toEqual([
      'echo-begins',
      'year-of-conversations',
      'facetime-era',
      'inner-circle',
      'communication-personality',
      'year-in-numbers',
    ])
    expect(p.skipped).toEqual([])
  })

  it('matches the stored plan for 2026 (themes, durations, seeds)', () => {
    const p = plan(synthetic2026, PROTOTYPE_STORY)
    expect(p.scenes.map((s) => [s.definition.id, s.theme, s.duration])).toEqual([
      ['echo-begins', 'echo-aurora', 10],
      ['year-of-conversations', 'echo-aurora', 12.5],
      ['facetime-era', 'emerald-flow', 13],
      ['inner-circle', 'prism', 12.5],
      ['communication-personality', 'solar-echo', 12.5],
      ['year-in-numbers', 'midnight-echo', 6.5],
    ])
    expect(p.scenes[1]?.seed).toBe(sceneSeed(2026, 'year-of-conversations'))
  })

  it('is deterministic: the same input gives an identical plan', () => {
    const a = plan(synthetic2026, PROTOTYPE_STORY)
    const b = plan(structuredClone(synthetic2026), PROTOTYPE_STORY)
    expect(b.scenes.map((s) => [s.definition.id, s.seed, s.theme, s.data])).toEqual(a.scenes.map((s) => [s.definition.id, s.seed, s.theme, s.data]))
  })

  it('gives each year its own seeds, so 2025 and 2026 do not share layouts', () => {
    const a = plan(synthetic2025, PROTOTYPE_STORY)
    const b = plan(synthetic2026, PROTOTYPE_STORY)
    expect(a.scenes[1]?.seed).not.toBe(b.scenes[1]?.seed)
    expect(a.scenes).toHaveLength(6)
  })

  it('skips the FaceTime scene when there are no answered FaceTime calls, and says why', () => {
    const input = withMetrics(synthetic2026, (i) => {
      i.metrics.facetime = null
    })
    const p = plan(input, PROTOTYPE_STORY)
    expect(p.scenes.map((s) => s.definition.id)).not.toContain('facetime-era')
    expect(p.skipped).toEqual([{ id: 'facetime-era', reason: 'missing-metric', detail: 'No answered FaceTime calls' }])
    const summary = p.scenes.at(-1)?.data as { facetime: unknown }
    expect(summary.facetime).toBeNull() // the summary never invents the missing number
  })

  it('skips the personality scene when no archetype clears its threshold', () => {
    const input = withMetrics(synthetic2026, (i) => {
      i.metrics.archetype.winner = null
    })
    const p = plan(input, PROTOTYPE_STORY)
    expect(p.skipped.map((s) => [s.id, s.reason])).toEqual([['communication-personality', 'below-threshold']])
  })

  it('skips the inner circle with fewer than three two-way contacts', () => {
    const input = withMetrics(synthetic2026, (i) => {
      if (i.metrics.people) i.metrics.people.top = i.metrics.people.top.slice(0, 2)
    })
    expect(plan(input, PROTOTYPE_STORY).skipped.map((s) => s.id)).toEqual(['inner-circle'])
  })

  it('honours user-hidden scenes and a story-wide theme override', () => {
    const p = plan(synthetic2026, PROTOTYPE_STORY, { hidden: ['inner-circle'], themeOverride: 'frost' })
    expect(p.skipped).toEqual([{ id: 'inner-circle', reason: 'user-hidden', detail: 'Hidden by the user' }])
    expect(new Set(p.scenes.map((s) => s.theme))).toEqual(new Set(['frost']))
  })

  it('rejects duplicate story ids', () => {
    const first = PROTOTYPE_STORY[0]
    if (!first) throw new Error('no stories')
    expect(() => plan(synthetic2026, [first, first])).toThrow(/Duplicate/)
  })

  it('passes scenes only the data their eligibility checked', () => {
    const p = plan(synthetic2026, PROTOTYPE_STORY)
    expect(p.scenes[1]?.data).toEqual({ total: 17809, sent: 7952, received: 9857 })
  })

  it('describes every scene with its real values for screen readers', () => {
    const p = plan(synthetic2026, PROTOTYPE_STORY)
    const sentences = p.scenes.map((s) => s.definition.describe(s.data as never))
    expect(sentences[1]).toBe('You exchanged 17,809 messages: 7,952 sent (44.7%) and 9,857 received (55.3%).')
    expect(sentences[2]).toContain('155.3 hours on FaceTime (155 h 19 min 35 s) across 479 answered calls, about 6.5 days of nonstop calls')
    expect(sentences[2]).toContain('4 h 47 min 12 s')
    expect(sentences[3]).toContain('1, Sasha Ivanova, 4,153 messages')
    expect(sentences[4]).toContain('The FaceTimer')
    expect(sentences[4]).toContain('not a personality assessment')
    expect(sentences[5]).toContain('A 214-day streak with Sasha Ivanova')
  })
})
