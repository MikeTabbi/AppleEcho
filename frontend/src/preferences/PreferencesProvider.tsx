import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'

import { loadPreferences, type Preferences, PreferencesContext, type PreferencesValue, savePreferences } from './preferences'

export function PreferencesProvider({ children, initial }: { children: ReactNode; initial?: Partial<Preferences> }) {
  const [preferences, setPreferences] = useState<Preferences>(() => ({ ...loadPreferences(), ...initial }))
  useEffect(() => savePreferences(preferences), [preferences])
  const setPreference = useCallback(<K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    setPreferences((current) => ({ ...current, [key]: value }))
  }, [])
  const value = useMemo<PreferencesValue>(() => ({ ...preferences, setPreference }), [preferences, setPreference])
  return <PreferencesContext value={value}>{children}</PreferencesContext>
}
