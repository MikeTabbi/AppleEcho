import { useSyncExternalStore } from 'react'

import type { AccessibilityKey } from './context'

/**
 * The Mac's accessibility settings as browsers expose them. Some browsers (Safari, notably)
 * do not yet report prefers-reduced-transparency, which is why AppleEcho also offers overrides.
 */
export const MEDIA_QUERIES: Record<AccessibilityKey, string> = {
  reduceMotion: '(prefers-reduced-motion: reduce)',
  reduceTransparency: '(prefers-reduced-transparency: reduce)',
  increaseContrast: '(prefers-contrast: more)',
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}
