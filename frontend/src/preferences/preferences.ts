import { createContext, use } from 'react'

import type { ContactDisplayMode } from '../privacy/contacts'

/**
 * Interaction and display preferences. They are not communication data, so they may live in
 * `localStorage` (key `appleecho.preferences.v1`), like the theme. The session token never does.
 */
export interface Preferences {
  /** Single-key shortcuts in the Wrapped player (arrows, Page keys, Space, Home). */
  shortcuts: boolean
  /** How visible people are written. Export previews ignore this and default to anonymous. */
  contactDisplay: ContactDisplayMode
}

export const DEFAULT_APP_PREFERENCES: Preferences = { shortcuts: true, contactDisplay: 'full' }

const KEY = 'appleecho.preferences.v1'
const MODES: readonly ContactDisplayMode[] = ['full', 'first', 'initials', 'anonymous']

export function loadPreferences(): Preferences {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!raw || typeof raw !== 'object') return DEFAULT_APP_PREFERENCES
    const record = raw as Record<string, unknown>
    return {
      shortcuts: typeof record.shortcuts === 'boolean' ? record.shortcuts : DEFAULT_APP_PREFERENCES.shortcuts,
      contactDisplay: MODES.includes(record.contactDisplay as ContactDisplayMode)
        ? (record.contactDisplay as ContactDisplayMode)
        : DEFAULT_APP_PREFERENCES.contactDisplay,
    }
  } catch {
    return DEFAULT_APP_PREFERENCES
  }
}

export function savePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(preferences))
  } catch {
    // Storage unavailable: the choice lasts for this session.
  }
}

export interface PreferencesValue extends Preferences {
  setPreference: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void
}

export const PreferencesContext = createContext<PreferencesValue>({
  ...DEFAULT_APP_PREFERENCES,
  setPreference: () => {},
})

export function usePreferences(): PreferencesValue {
  return use(PreferencesContext)
}
