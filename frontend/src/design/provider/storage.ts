import { isThemeId } from '../themes/themes'
import type { ThemeId } from '../themes/types'
import {
  type AccessibilityPreferences,
  DEFAULT_PREFERENCES,
  type Preference,
} from './context'

/** Display preferences only. Communication data is never written to browser storage. */
const STORAGE_KEY = 'appleecho.design.v1'

export interface DesignSettings {
  themeId: ThemeId
  preferences: AccessibilityPreferences
}

const isPreference = (value: unknown): value is Preference =>
  value === 'system' || value === 'on' || value === 'off'

export function loadDesignSettings(): Partial<DesignSettings> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (!parsed || typeof parsed !== 'object') return {}
    const record = parsed as Record<string, unknown>
    const settings: Partial<DesignSettings> = {}
    if (isThemeId(record.themeId)) settings.themeId = record.themeId
    const stored = record.preferences as Record<string, unknown> | undefined
    if (stored && typeof stored === 'object') {
      const preferences = { ...DEFAULT_PREFERENCES }
      for (const key of Object.keys(preferences) as (keyof AccessibilityPreferences)[]) {
        const value = stored[key]
        if (isPreference(value)) preferences[key] = value
      }
      settings.preferences = preferences
    }
    return settings
  } catch {
    return {} // unreadable or unavailable storage: fall back to defaults
  }
}

export function saveDesignSettings(settings: DesignSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Storage unavailable (private mode, quota): settings simply last for this session.
  }
}
