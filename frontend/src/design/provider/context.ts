import { createContext, use } from 'react'

import type { EchoTheme, ThemeId } from '../themes/types'

export type Preference = 'system' | 'on' | 'off'
export type AccessibilityKey = 'reduceMotion' | 'reduceTransparency' | 'increaseContrast'
export type AccessibilityPreferences = Record<AccessibilityKey, Preference>
export type EffectiveAccessibility = Record<AccessibilityKey, boolean>

export const DEFAULT_PREFERENCES: AccessibilityPreferences = {
  reduceMotion: 'system',
  reduceTransparency: 'system',
  increaseContrast: 'system',
}

export interface EchoDesign {
  /** The theme on screen: a temporary override (a Wrapped scene) or the user's choice. */
  theme: EchoTheme
  /** The user's own, persisted choice. */
  chosenThemeId: ThemeId
  setThemeId: (id: ThemeId) => void
  /** A temporary theme that is not saved (Wrapped scenes). `null` returns to the user's choice. */
  setThemeOverride: (id: ThemeId | null) => void
  preferences: AccessibilityPreferences
  setPreference: (key: AccessibilityKey, value: Preference) => void
  /** Preferences resolved against the Mac's own accessibility settings. */
  accessibility: EffectiveAccessibility
}

export const EchoDesignContext = createContext<EchoDesign | null>(null)

export function useEchoDesign(): EchoDesign {
  const value = use(EchoDesignContext)
  if (!value) throw new Error('useEchoDesign must be used inside <EchoDesignProvider>')
  return value
}
