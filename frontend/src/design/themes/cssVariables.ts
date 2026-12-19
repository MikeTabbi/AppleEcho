import { rgba } from '../color/contrast'
import { GLOSS_FACTOR } from './legibility'
import type { EchoTheme } from './types'

export type CssVariables = Record<`--${string}`, string>

/** A theme as the --ae-* CSS variables that styles read. */
export function themeCssVariables(theme: EchoTheme): CssVariables {
  const { color, ambient, lighting, glass, typography } = theme
  return {
    '--ae-canvas': color.canvas,
    '--ae-canvas-deep': color.canvasDeep,
    '--ae-surface': color.surface,
    '--ae-text': color.text,
    '--ae-text-muted': color.textMuted,
    '--ae-accent': color.accent,
    '--ae-accent-alt': color.accentAlt,
    '--ae-accent-soft': color.accentSoft,
    '--ae-glow': color.glow,
    '--ae-ambient-1': ambient.colors[0],
    '--ae-ambient-2': ambient.colors[1],
    '--ae-ambient-3': ambient.colors[2],
    '--ae-ambient-4': ambient.colors[3],
    '--ae-ambient-opacity': String(ambient.opacity),
    // ambient.speed is not a CSS variable: changing a running animation's duration makes the
    // lights jump. The Phase 2 renderer scales its own clock by it instead.
    '--ae-light-key': lighting.key,
    '--ae-light-rim': lighting.rim,
    '--ae-glass-fill': rgba(glass.fill, glass.fillAlpha),
    '--ae-glass-gloss': rgba('#FFFFFF', glass.sheenAlpha * GLOSS_FACTOR),
    '--ae-glass-sheen': rgba('#FFFFFF', glass.sheenAlpha),
    '--ae-glass-edge': rgba('#FFFFFF', glass.edgeAlpha),
    '--ae-glass-shadow': rgba(glass.shadow, glass.shadowAlpha),
    '--ae-glass-blur': `var(--blur-glass-${glass.blur})`,
    '--ae-glass-saturate': String(glass.saturate),
    '--ae-display-weight': String(typography.displayWeight),
    '--ae-display-width': `${typography.displayWidth}%`,
  }
}
