/**
 * Formatting for numbers, durations, hours and dates shown in Wrapped. Every scene formats through
 * these helpers so the on-screen text, the screen-reader sentence and the export agree.
 * Locale: en-US for the prototype (the synthetic dataset is in America/New_York).
 */

const LOCALE = 'en-US'
const integer = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

export function formatCount(value: number): string {
  return integer.format(value)
}

/** Hours with one decimal: 559,175 s → "155.3". */
export function formatHours(seconds: number): string {
  return oneDecimal.format(seconds / 3600)
}

/** A percentage with one decimal: 0.4465 → "44.7%". */
export function formatPercent(share: number, digits = 1): string {
  return `${(share * 100).toFixed(digits)}%`
}

/** Exact duration: 17,232 s → "4 h 47 min 12 s". Zero parts are dropped, except "0 s". */
export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  const parts = [h ? `${h} h` : '', m ? `${m} min` : '', s ? `${s} s` : ''].filter(Boolean)
  return parts.length ? parts.join(' ') : '0 s'
}

/** Short duration for tight spaces: 17,232 s → "4 h 47 min" (seconds dropped, never rounded up). */
export function formatDurationShort(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (h && m) return `${h} h ${m} min`
  if (h) return `${h} h`
  return `${m} min`
}

/** 20 → "8 pm", 0 → "12 am", 12 → "12 pm". */
export function formatHour(hour: number): string {
  const suffix = hour < 12 ? 'am' : 'pm'
  const h = hour % 12 === 0 ? 12 : hour % 12
  return `${h} ${suffix}`
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export function monthName(month: number): string {
  return MONTHS[month - 1] ?? String(month)
}

/** ISO local date or timestamp → "18 July 2026". Reads the stored local date, so no time-zone shift. */
export function formatLocalDate(iso: string): string {
  const [y, mo, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} ${monthName(mo ?? 0)} ${y}`
}

/** ISO local timestamp → "21:12" (24-hour, as stored). */
export function formatLocalTime(iso: string): string {
  return iso.slice(11, 16)
}

/** "Sasha Ivanova" → "S. I." for presenting with names hidden. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase()}.`)
    .join(' ')
}
