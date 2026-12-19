import { rgba } from '../color/contrast'
import { motionCssVariables } from '../motion/css'
import { type CssVariables, themeCssVariables } from '../themes/cssVariables'
import type { EchoTheme } from '../themes/types'
import type { AccessibilityPreferences, EffectiveAccessibility } from './context'

export function resolveAccessibility(
  preferences: AccessibilityPreferences,
  system: EffectiveAccessibility,
): EffectiveAccessibility {
  const resolve = (key: keyof AccessibilityPreferences) =>
    preferences[key] === 'system' ? system[key] : preferences[key] === 'on'
  return {
    reduceMotion: resolve('reduceMotion'),
    reduceTransparency: resolve('reduceTransparency'),
    increaseContrast: resolve('increaseContrast'),
  }
}

/**
 * Every CSS variable for a theme under the given accessibility settings. Accessibility changes
 * are expressed as variable values here, so components never branch on them for colour.
 */
export function resolveCssVariables(
  theme: EchoTheme,
  accessibility: EffectiveAccessibility,
): CssVariables {
  const variables = { ...motionCssVariables(), ...themeCssVariables(theme) }
  if (accessibility.reduceTransparency || accessibility.increaseContrast) {
    variables['--ae-glass-fill'] = theme.color.surface
    variables['--ae-glass-gloss'] = 'transparent'
    variables['--ae-ambient-opacity'] = String(Number((theme.ambient.opacity * 0.6).toFixed(3)))
  }
  if (accessibility.increaseContrast) {
    variables['--ae-text-muted'] = theme.color.text
    variables['--ae-glass-edge'] = rgba(theme.color.text, 0.55)
  }
  return variables
}
