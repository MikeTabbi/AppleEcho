import { describe, expect, it } from 'vitest'

import { themeCssVariables } from './cssVariables'
import { LEGIBILITY_THRESHOLDS, legibilityReport } from './legibility'
import { DEFAULT_THEME_ID, isThemeId, themeList, themes } from './themes'

describe('theme catalogue', () => {
  it('contains the six themes named in the creative direction', () => {
    expect(themeList.map((theme) => theme.name)).toEqual([
      'Echo Aurora',
      'Midnight Echo',
      'Emerald Flow',
      'Solar Echo',
      'Prism',
      'Frost',
    ])
    expect(themes[DEFAULT_THEME_ID].name).toBe('Echo Aurora')
    expect(themes.frost.scheme).toBe('light')
  })

  it('keys each theme by its own id', () => {
    for (const [id, theme] of Object.entries(themes)) expect(theme.id).toBe(id)
  })

  it('recognises valid ids only', () => {
    expect(isThemeId('prism')).toBe(true)
    expect(isThemeId('neon')).toBe(false)
    expect(isThemeId(undefined)).toBe(false)
  })

  it('produces the same set of CSS variables for every theme', () => {
    const reference = Object.keys(themeCssVariables(themes[DEFAULT_THEME_ID])).sort()
    for (const theme of themeList) {
      expect(Object.keys(themeCssVariables(theme)).sort()).toEqual(reference)
    }
  })

  it('stays inside the display font axes', () => {
    for (const { typography } of themeList) {
      expect(typography.displayWeight).toBeGreaterThanOrEqual(200)
      expect(typography.displayWeight).toBeLessThanOrEqual(800)
      expect(typography.displayWidth).toBeGreaterThanOrEqual(75)
      expect(typography.displayWidth).toBeLessThanOrEqual(100)
    }
  })
})

describe.each(themeList)('$name legibility', (theme) => {
  const report = legibilityReport(theme)
  const { enhanced, body, nonText } = LEGIBILITY_THRESHOLDS

  it('primary text reaches AAA on the canvas and on solid surfaces', () => {
    expect(report.textOnCanvas).toBeGreaterThanOrEqual(enhanced)
    expect(report.textOnSurface).toBeGreaterThanOrEqual(enhanced)
  })

  it('primary text reaches AA over the brightest ambient light', () => {
    expect(report.textOnAmbient).toBeGreaterThanOrEqual(body)
  })

  it('all text reaches AA on glass in front of the brightest light', () => {
    expect(report.textOnGlass).toBeGreaterThanOrEqual(body)
    expect(report.mutedOnGlass).toBeGreaterThanOrEqual(body)
  })

  it('muted text reaches AA on the canvas and on solid surfaces', () => {
    expect(report.mutedOnCanvas).toBeGreaterThanOrEqual(body)
    expect(report.mutedOnSurface).toBeGreaterThanOrEqual(body)
  })

  it('the accent is distinguishable as a control colour', () => {
    expect(report.accentOnCanvas).toBeGreaterThanOrEqual(nonText)
  })
})
