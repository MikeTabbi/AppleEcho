import { describe, expect, it } from 'vitest'

import { formatCount, formatDuration, formatDurationShort, formatHour, formatHours, formatLocalDate, formatLocalTime, formatPercent, initials } from './format'
import { hashString, seededRandom } from './seed'

describe('format', () => {
  it('formats counts, hours and percentages exactly', () => {
    expect(formatCount(17809)).toBe('17,809')
    expect(formatHours(559175)).toBe('155.3')
    expect(formatPercent(7952 / 17809)).toBe('44.7%')
  })

  it('formats durations without rounding up', () => {
    expect(formatDuration(17232)).toBe('4 h 47 min 12 s')
    expect(formatDuration(3600)).toBe('1 h')
    expect(formatDuration(0)).toBe('0 s')
    expect(formatDurationShort(17232)).toBe('4 h 47 min')
    expect(formatDurationShort(3599)).toBe('59 min')
  })

  it('formats local hours, dates and times as stored (no time-zone shift)', () => {
    expect([0, 12, 20, 23].map(formatHour)).toEqual(['12 am', '12 pm', '8 pm', '11 pm'])
    expect(formatLocalDate('2026-07-18T21:12:00-04:00')).toBe('18 July 2026')
    expect(formatLocalTime('2026-07-18T21:12:00-04:00')).toBe('21:12')
    expect(initials('Sasha Ivanova')).toBe('S. I.')
  })
})

describe('seeds', () => {
  it('are stable and repeatable', () => {
    expect(hashString('2026:inner-circle')).toBe(hashString('2026:inner-circle'))
    const a = seededRandom(42)
    const b = seededRandom(42)
    const xs = Array.from({ length: 5 }, () => a())
    expect(Array.from({ length: 5 }, () => b())).toEqual(xs)
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true)
  })
})
