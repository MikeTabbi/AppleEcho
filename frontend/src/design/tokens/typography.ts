/**
 * Type roles. The sizes live in src/styles/index.css (@theme, --text-*) so Tailwind can build
 * utilities; this list names each role, its utility class and when to use it. A test keeps the
 * two in sync.
 */
export const typeRoles = [
  { role: 'Hero', token: 'hero', face: 'display', usage: 'One per scene: the year, the big reveal.' },
  { role: 'Display', token: 'display', face: 'display', usage: 'Statistics and scene titles.' },
  { role: 'Title', token: 'title', face: 'display', usage: 'Section and card headings.' },
  { role: 'Narrative', token: 'narrative', face: 'narrative', usage: 'The story voice, in italics.' },
  { role: 'Eyebrow', token: 'eyebrow', face: 'interface', usage: 'Labels above titles, uppercase.' },
] as const

export const fontFaces = {
  display: 'Bricolage Grotesque Variable',
  narrative: 'Instrument Serif',
  interface: 'system-ui',
} as const
