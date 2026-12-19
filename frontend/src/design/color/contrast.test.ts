import { describe, expect, it } from 'vitest'

import {
  contrastRatio,
  formatRatio,
  mix,
  parseHex,
  relativeLuminance,
  rgba,
  toHex,
  wcagLevel,
} from './contrast'

describe('colour maths', () => {
  it('parses short and long hex colours', () => {
    expect(parseHex('#fff')).toEqual([255, 255, 255])
    expect(parseHex('0B1A2C')).toEqual([11, 26, 44])
    expect(() => parseHex('blue')).toThrow('Not a hex colour')
  })

  it('round-trips hex', () => {
    expect(toHex(parseHex('#7c8cff'))).toBe('#7c8cff')
  })

  it('matches WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5)
    expect(contrastRatio('#777777', '#777777')).toBe(1)
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1)
    // #767676 on white is the well-known AA boundary colour, 4.54:1.
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2)
  })

  it('is symmetric', () => {
    expect(contrastRatio('#123456', '#fedcba')).toBe(contrastRatio('#fedcba', '#123456'))
  })

  it('composites like a browser (source-over, sRGB)', () => {
    expect(mix('#FFFFFF', 0.5, '#000000')).toBe('#808080')
    expect(mix('#123456', 1, '#000000')).toBe('#123456')
    expect(mix('#123456', 0, '#abcdef')).toBe('#abcdef')
  })

  it('formats for CSS and for people', () => {
    expect(rgba('#FF8000', 0.25)).toBe('rgb(255 128 0 / 0.25)')
    expect(formatRatio(4.5321)).toBe('4.5:1')
    expect([7.1, 4.6, 3.2, 2.9].map(wcagLevel)).toEqual(['AAA', 'AA', 'AA Large', 'Fail'])
  })
})
