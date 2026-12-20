import { describe, expect, it } from 'vitest'

import { synthetic2026, withMetrics } from '../wrapped/test/fixtures'
import { anonymousLetters, displayContact, displayInEveryMode, letterFor, refFromPerson } from './contacts'

// Fictional people only.
const avery = { contactId: 7, name: 'Avery Lindqvist', visibility: 'shown' as const }
const letters = new Map([[7, 'B']])

describe('contact display', () => {
  it('writes a visible person in each display mode', () => {
    expect(displayContact(avery, 'full', letters)).toEqual({ text: 'Avery Lindqvist', initial: 'A', kind: 'name' })
    expect(displayContact(avery, 'first', letters).text).toBe('Avery')
    expect(displayContact(avery, 'initials', letters).text).toBe('A. L.')
    expect(displayContact(avery, 'anonymous', letters)).toEqual({ text: 'Contact B', initial: 'B', kind: 'anonymous' })
  })

  it('handles one-word and padded names', () => {
    const mono = { contactId: 7, name: '  Sol  ', visibility: 'shown' as const }
    expect(displayContact(mono, 'initials', letters).text).toBe('S.')
    expect(displayContact(mono, 'first', letters).text).toBe('Sol')
  })

  it('a hidden name is anonymous in every mode, even "full"', () => {
    const hidden = { contactId: 7, name: null, visibility: 'name_hidden' as const }
    for (const label of Object.values(displayInEveryMode(hidden, letters))) {
      expect(label).toEqual({ text: 'Contact B', initial: 'B', kind: 'anonymous' })
    }
  })

  it('a hidden identity gets no letter and no glyph, so scenes cannot be linked', () => {
    const label = displayContact({ contactId: null, name: null, visibility: 'identity_hidden' }, 'full', letters)
    expect(label).toEqual({ text: 'A hidden person', initial: null, kind: 'hidden' })
  })

  it('excluded people and unknown callers are never named', () => {
    expect(displayContact({ contactId: null, name: null, visibility: 'excluded' }, 'full', letters).kind).toBe('excluded')
    expect(displayContact({ contactId: null, name: null, visibility: 'unknown_caller' }, 'full', letters).text).toBe('An unknown caller')
  })

  it('a missing Contacts source falls back to the anonymous label, not a raw identifier', () => {
    const label = displayContact({ contactId: 7, name: null, visibility: 'name_unavailable' }, 'full', letters)
    expect(label.text).toBe('Contact B')
  })

  it('letters run A…Z, then AA, AB', () => {
    expect([0, 1, 25, 26, 27].map(letterFor)).toEqual(['A', 'B', 'Z', 'AA', 'AB'])
  })
})

describe('anonymous letters within one recap', () => {
  it('follow the ranking, so the same person has the same letter everywhere', () => {
    const map = anonymousLetters(synthetic2026)
    const top = synthetic2026.metrics.people?.top ?? []
    expect(top.length).toBeGreaterThan(2)
    top.forEach((person, i) => expect(map.get(person.contact_id as number)).toBe(letterFor(i)))
    // The streak and the longest call are with people already lettered by the ranking.
    const streak = synthetic2026.metrics.streak
    expect(map.get(streak?.contact_id as number)).toBe(map.get(top[0]?.contact_id as number))
  })

  it('skip hidden identities, which have no id', () => {
    const input = withMetrics(synthetic2026, (i) => {
      const first = i.metrics.people?.top[0]
      if (first) Object.assign(first, { contact_id: null, display_name: null, visibility: 'identity_hidden' })
    })
    const map = anonymousLetters(input)
    const second = input.metrics.people?.top[1]
    expect(map.get(second?.contact_id as number)).toBe('A')
  })

  it('refFromPerson carries exactly what the API sent', () => {
    expect(refFromPerson({ contact_id: 3, display_name: null, visibility: 'name_hidden' })).toEqual({ contactId: 3, name: null, visibility: 'name_hidden' })
  })
})
