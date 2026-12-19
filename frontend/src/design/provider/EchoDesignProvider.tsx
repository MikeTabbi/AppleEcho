import { MotionConfig } from 'motion/react'
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'

import { spring } from '../motion/tokens'
import { DEFAULT_THEME_ID, themes } from '../themes/themes'
import type { ThemeId } from '../themes/types'
import {
  type AccessibilityKey,
  type AccessibilityPreferences,
  DEFAULT_PREFERENCES,
  type EchoDesign,
  EchoDesignContext,
  type Preference,
} from './context'
import { resolveAccessibility, resolveCssVariables } from './resolve'
import { loadDesignSettings, saveDesignSettings } from './storage'
import { MEDIA_QUERIES, useMediaQuery } from './systemPreferences'

interface EchoDesignProviderProps {
  children: ReactNode
  /** Overrides the stored theme (tests, previews). */
  initialThemeId?: ThemeId
}

/**
 * Applies Echo Design to the document: theme and motion tokens as --ae-* variables on <html>,
 * accessibility state as data attributes, and Motion's reduced-motion mode.
 */
export function EchoDesignProvider({ children, initialThemeId }: EchoDesignProviderProps) {
  const [stored] = useState(loadDesignSettings)
  const [themeId, setThemeId] = useState<ThemeId>(
    initialThemeId ?? stored.themeId ?? DEFAULT_THEME_ID,
  )
  // Wrapped scenes set their theme here. It is never persisted, so leaving Wrapped restores the
  // user's own choice.
  const [themeOverride, setThemeOverride] = useState<ThemeId | null>(null)
  const [preferences, setPreferences] = useState<AccessibilityPreferences>(
    stored.preferences ?? DEFAULT_PREFERENCES,
  )

  const systemReduceMotion = useMediaQuery(MEDIA_QUERIES.reduceMotion)
  const systemReduceTransparency = useMediaQuery(MEDIA_QUERIES.reduceTransparency)
  const systemIncreaseContrast = useMediaQuery(MEDIA_QUERIES.increaseContrast)

  const accessibility = useMemo(
    () =>
      resolveAccessibility(preferences, {
        reduceMotion: systemReduceMotion,
        reduceTransparency: systemReduceTransparency,
        increaseContrast: systemIncreaseContrast,
      }),
    [preferences, systemReduceMotion, systemReduceTransparency, systemIncreaseContrast],
  )
  const theme = themes[themeOverride ?? themeId]

  useLayoutEffect(() => {
    const root = document.documentElement
    for (const [name, value] of Object.entries(resolveCssVariables(theme, accessibility))) {
      root.style.setProperty(name, value)
    }
    root.style.colorScheme = theme.scheme
    root.dataset.theme = theme.id
    root.dataset.reduceMotion = String(accessibility.reduceMotion)
    root.dataset.reduceTransparency = String(accessibility.reduceTransparency)
    root.dataset.contrast = accessibility.increaseContrast ? 'more' : 'standard'
  }, [theme, accessibility])

  useEffect(() => {
    saveDesignSettings({ themeId, preferences })
  }, [themeId, preferences])

  const setPreference = useCallback((key: AccessibilityKey, value: Preference) => {
    setPreferences((current) => ({ ...current, [key]: value }))
  }, [])

  const value = useMemo<EchoDesign>(
    () => ({
      theme,
      chosenThemeId: themeId,
      setThemeId,
      setThemeOverride,
      preferences,
      setPreference,
      accessibility,
    }),
    [theme, themeId, preferences, setPreference, accessibility],
  )

  return (
    <EchoDesignContext value={value}>
      <MotionConfig
        reducedMotion={accessibility.reduceMotion ? 'always' : 'never'}
        transition={spring[theme.motion.spring]}
      >
        {children}
      </MotionConfig>
    </EchoDesignContext>
  )
}
