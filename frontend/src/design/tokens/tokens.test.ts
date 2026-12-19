import { describe, expect, it } from 'vitest'

import css from '../../styles/index.css?raw'
import { motionCssVariables } from '../motion/css'
import { duration, ease, spring } from '../motion/tokens'
import { themeCssVariables } from '../themes/cssVariables'
import { DEFAULT_THEME_ID, themeList, themes } from '../themes/themes'
import { fontFaces, typeRoles } from './typography'

const generated = new Set(
  Object.keys({ ...motionCssVariables(), ...themeCssVariables(themes[DEFAULT_THEME_ID]) }),
)
const captures = (pattern: RegExp) => [...css.matchAll(pattern)].map((match) => match[1] ?? '')

describe('CSS and TypeScript tokens stay in sync', () => {
  it('every --ae-* variable the stylesheet reads is generated from TypeScript', () => {
    const read = new Set(captures(/var\((--ae-[\w-]+)/g))
    expect(read.size).toBeGreaterThan(10)
    expect([...read].filter((name) => !generated.has(name))).toEqual([])
  })

  it('every registered (transitionable) property is generated', () => {
    const registered = captures(/@property (--ae-[\w-]+)/g)
    expect(registered.length).toBeGreaterThan(0)
    expect(registered.filter((name) => !generated.has(name))).toEqual([])
  })

  it('every glass tier a theme can choose exists in the stylesheet', () => {
    for (const theme of themeList) expect(css).toContain(`--blur-glass-${theme.glass.blur}:`)
  })

  it('every type role has a size in the stylesheet', () => {
    for (const { token } of typeRoles) expect(css).toContain(`--text-${token}:`)
  })

  it('font families match', () => {
    expect(css).toContain(`"${fontFaces.display}"`)
    expect(css).toContain(`"${fontFaces.narrative}"`)
  })
})

describe('motion tokens', () => {
  it('story durations grow from instant to epic', () => {
    const story = Object.entries(duration)
      .filter(([name]) => name !== 'ambient')
      .map(([, seconds]) => seconds)
    expect(story).toEqual([...story].sort((a, b) => a - b))
  })

  it('curves are valid cubic Béziers (x within 0–1)', () => {
    for (const [x1, , x2] of Object.values(ease)) {
      for (const x of [x1, x2]) {
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThanOrEqual(1)
      }
    }
  })

  it('springs settle', () => {
    for (const preset of Object.values(spring)) {
      expect(preset.visualDuration).toBeGreaterThan(0)
      expect(preset.bounce).toBeGreaterThanOrEqual(0)
      expect(preset.bounce).toBeLessThan(1)
    }
  })

  it('are exposed to CSS with matching values', () => {
    const variables = motionCssVariables()
    expect(variables['--ae-duration-quick']).toBe('200ms')
    expect(variables['--ae-duration-ambient']).toBe('28000ms')
    expect(variables['--ae-ease-in-out']).toBe('cubic-bezier(0.65, 0, 0.35, 1)')
  })
})
