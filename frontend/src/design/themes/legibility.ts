import { contrastRatio, mix } from '../color/contrast'
import type { EchoTheme } from './types'

/** The gloss gradient on glass is the rim sheen at this strength (see glass in index.css). */
export const GLOSS_FACTOR = 0.22

export const LEGIBILITY_THRESHOLDS = {
  enhanced: 7, // WCAG AAA body text
  body: 4.5, // WCAG AA body text
  nonText: 3, // WCAG AA large text and UI components
} as const

/** Each ambient light at full strength over the canvas: the brightest backdrops text can meet. */
export function ambientBackdrops(theme: EchoTheme): string[] {
  return theme.ambient.colors.map((light) => mix(light, theme.ambient.opacity, theme.color.canvas))
}

/** The same backdrops seen through glass at its glossiest point (the top edge). */
export function glassBackdrops(theme: EchoTheme): string[] {
  const { fill, fillAlpha, sheenAlpha } = theme.glass
  return ambientBackdrops(theme).map((backdrop) =>
    mix('#FFFFFF', sheenAlpha * GLOSS_FACTOR, mix(fill, fillAlpha, backdrop)),
  )
}

export interface LegibilityReport {
  textOnCanvas: number
  mutedOnCanvas: number
  textOnSurface: number
  mutedOnSurface: number
  accentOnCanvas: number
  /** Worst case: primary text directly over the brightest ambient light. */
  textOnAmbient: number
  /** Worst case: text on glass in front of the brightest ambient light. */
  textOnGlass: number
  mutedOnGlass: number
}

export function legibilityReport(theme: EchoTheme): LegibilityReport {
  const { color } = theme
  const worst = (foreground: string, backdrops: string[]) =>
    Math.min(...backdrops.map((backdrop) => contrastRatio(foreground, backdrop)))
  const glass = glassBackdrops(theme)
  return {
    textOnCanvas: contrastRatio(color.text, color.canvas),
    mutedOnCanvas: contrastRatio(color.textMuted, color.canvas),
    textOnSurface: contrastRatio(color.text, color.surface),
    mutedOnSurface: contrastRatio(color.textMuted, color.surface),
    accentOnCanvas: contrastRatio(color.accent, color.canvas),
    textOnAmbient: worst(color.text, ambientBackdrops(theme)),
    textOnGlass: worst(color.text, glass),
    mutedOnGlass: worst(color.textMuted, glass),
  }
}
