import type { Visibility, WrappedInput } from '../wrapped/engine/types'

/**
 * Contact display: the one place AppleEcho turns a person into text (docs/PRIVACY.md,
 * "Contact privacy"). Wrapped scenes, overlays, rankings, screen-reader sentences and export
 * previews all go through `displayContact`. Nothing renders `display_name` directly.
 *
 * Two layers, deliberately separate:
 * - **Display modes** (`full`, `first`, `initials`, `anonymous`) are a presentation preference.
 *   They change how a visible person is written.
 * - **Privacy rules** are applied by the API before data reaches the page: a hidden name or
 *   identity is never sent, so it cannot leak into markup, exports or accessibility labels.
 *   Here they arrive as `visibility`.
 */

export type ContactDisplayMode = 'full' | 'first' | 'initials' | 'anonymous'

export const CONTACT_DISPLAY_MODES: readonly { value: ContactDisplayMode; label: string; example: string }[] = [
  { value: 'full', label: 'Full name', example: 'Avery Lindqvist' },
  { value: 'first', label: 'First name', example: 'Avery' },
  { value: 'initials', label: 'Initials', example: 'A. L.' },
  { value: 'anonymous', label: 'Anonymous', example: 'Contact A' },
]

/** What the API says about one person: an id (null when their identity is hidden), a name
 * (null when withheld or unknown) and why. */
export interface ContactRef {
  contactId: number | null
  name: string | null
  visibility: Visibility
}

export interface ContactLabel {
  /** The text to show and announce. */
  text: string
  /** One or two letters for a glyph, or null when the person must not have one. */
  initial: string | null
  /** How the text was made, for styling and tests. */
  kind: 'name' | 'anonymous' | 'hidden' | 'excluded' | 'unknown'
}

/** "A", …, "Z", "AA", "AB", … */
export function letterFor(index: number): string {
  let n = index
  let out = ''
  do {
    out = String.fromCharCode(65 + (n % 26)) + out
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return out
}

/**
 * Anonymous letters for one recap, so "Contact B" is the same person in every scene. People are
 * lettered in the order the story meets them: the ranking first, then the streak, then the longest
 * call. A person whose identity is hidden has no id and gets no letter, so scenes cannot be
 * linked together.
 */
export function anonymousLetters(input: WrappedInput): Map<number, string> {
  const ids: number[] = []
  const add = (id: number | null | undefined) => {
    if (id != null && !ids.includes(id)) ids.push(id)
  }
  for (const person of input.metrics.people?.top ?? []) add(person.contact_id)
  add(input.metrics.streak?.contact_id)
  add(input.metrics.facetime?.longest_call.contact_id)
  return new Map(ids.map((id, i) => [id, letterFor(i)]))
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts
  return letters.map((p) => `${(p ?? '').slice(0, 1).toUpperCase()}.`).join(' ')
}

export function displayContact(ref: ContactRef, mode: ContactDisplayMode, letters: Map<number, string>): ContactLabel {
  switch (ref.visibility) {
    case 'identity_hidden':
      return { text: 'A hidden person', initial: null, kind: 'hidden' }
    case 'excluded':
      return { text: 'Someone you excluded', initial: null, kind: 'excluded' }
    case 'unknown_caller':
      return { text: 'An unknown caller', initial: null, kind: 'unknown' }
    default:
      break
  }
  const letter = ref.contactId != null ? letters.get(ref.contactId) : undefined
  const anonymous: ContactLabel = { text: letter ? `Contact ${letter}` : 'A contact', initial: letter ?? null, kind: 'anonymous' }
  if (ref.visibility !== 'shown' || !ref.name || mode === 'anonymous') return anonymous
  switch (mode) {
    case 'full':
      return { text: ref.name, initial: ref.name.slice(0, 1).toUpperCase(), kind: 'name' }
    case 'first':
      return { text: firstName(ref.name), initial: ref.name.slice(0, 1).toUpperCase(), kind: 'name' }
    case 'initials':
      return { text: initials(ref.name), initial: ref.name.slice(0, 1).toUpperCase(), kind: 'name' }
  }
}

export function displayInEveryMode(ref: ContactRef, letters: Map<number, string>): Record<ContactDisplayMode, ContactLabel> {
  return {
    full: displayContact(ref, 'full', letters),
    first: displayContact(ref, 'first', letters),
    initials: displayContact(ref, 'initials', letters),
    anonymous: displayContact(ref, 'anonymous', letters),
  }
}

export const refFromPerson = (p: { contact_id: number | null; display_name: string | null; visibility: Visibility }): ContactRef => ({
  contactId: p.contact_id,
  name: p.display_name,
  visibility: p.visibility,
})
