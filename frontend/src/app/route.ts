import { useEffect, useState } from 'react'

/**
 * Hash routes, so the built app works from any static host or a packaged webview without server
 * rewrites, and without a router dependency:
 *   #/               overview
 *   #/wrapped/2026   the Wrapped story for a year (#/wrapped picks the latest year)
 *   #/design-lab     the design-system lab and personality gallery
 *   #/settings       data & privacy (mode, consent, contact privacy, shortcuts)
 *   #/onboarding     the simulated data-access onboarding
 */
export type Route =
  | { name: 'overview' }
  | { name: 'wrapped'; year: number | null }
  | { name: 'design-lab' }
  | { name: 'settings' }
  | { name: 'onboarding' }

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/\/+$/, '') || '/'
  if (path === '/design-lab') return { name: 'design-lab' }
  if (path === '/settings') return { name: 'settings' }
  if (path === '/onboarding') return { name: 'onboarding' }
  const wrapped = /^\/wrapped(?:\/(\d{4}))?$/.exec(path)
  if (wrapped) return { name: 'wrapped', year: wrapped[1] ? Number(wrapped[1]) : null }
  return { name: 'overview' }
}

export function hrefFor(route: Route): string {
  switch (route.name) {
    case 'overview':
      return '#/'
    case 'design-lab':
      return '#/design-lab'
    case 'settings':
      return '#/settings'
    case 'onboarding':
      return '#/onboarding'
    case 'wrapped':
      return route.year ? `#/wrapped/${route.year}` : '#/wrapped'
  }
}

export function navigate(route: Route, { replace = false } = {}) {
  const href = hrefFor(route)
  if (replace) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${href}`)
  else window.location.hash = href
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash))
  useEffect(() => {
    const sync = () => setRoute(parseRoute(window.location.hash))
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  return route
}
