import { type RefObject, useCallback, useEffect, useState } from 'react'

type WebKitDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> }
type WebKitElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }

/** The Fullscreen API, with WebKit's prefixed fallback. */
export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const doc = typeof document === 'undefined' ? null : (document as WebKitDocument)
  const current = () => doc?.fullscreenElement ?? doc?.webkitFullscreenElement ?? null
  const [active, setActive] = useState(() => Boolean(current()))
  const supported = Boolean(doc && (doc.fullscreenEnabled || 'webkitExitFullscreen' in doc))

  useEffect(() => {
    const sync = () => setActive(Boolean(current()))
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('webkitfullscreenchange', sync)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('webkitfullscreenchange', sync)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggle = useCallback(async () => {
    try {
      if (current()) {
        await (doc?.exitFullscreen?.() ?? doc?.webkitExitFullscreen?.())
      } else {
        const el = ref.current as WebKitElement | null
        await (el?.requestFullscreen?.() ?? el?.webkitRequestFullscreen?.())
      }
    } catch {
      // Refused (no user gesture, or not allowed): the player still works in the window.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref])

  const exit = useCallback(async () => {
    if (current()) await (doc?.exitFullscreen?.() ?? doc?.webkitExitFullscreen?.())?.catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { active, supported, toggle, exit }
}
