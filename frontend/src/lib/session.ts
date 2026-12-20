/**
 * The API session token, held in memory only (docs/SECURITY.md, "Bootstrap").
 *
 * The dev and preview servers place the token in the HTML document as inert JSON
 * (`<script type="application/json" id="appleecho-session">`, frontend/build/sessionBootstrap.ts).
 * It is read once, the element is removed from the page, and the value lives in this module's
 * closure. It is never written to localStorage, sessionStorage, a cookie, a URL or a log. A
 * reload asks the server again, which is also how a restarted API's new token reaches the page.
 */

const ELEMENT_ID = 'appleecho-session'

let token: string | null = null
let read = false

function readOnce(): void {
  if (read) return
  read = true
  if (typeof document === 'undefined') return
  const element = document.getElementById(ELEMENT_ID)
  if (!element) return
  try {
    const parsed: unknown = JSON.parse(element.textContent ?? 'null')
    const value = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>).token : null
    token = typeof value === 'string' && value.length >= 43 ? value : null
  } catch {
    token = null
  }
  element.remove()
}

/** Whether this page received a session token from the server that served it. */
export function hasSession(): boolean {
  readOnce()
  return token !== null
}

/** The Authorization header for API requests, or nothing when there is no session. */
export function authorization(): Record<string, string> {
  readOnce()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

/** Tests only: start over as if the page had just loaded. */
export function resetSessionForTests(): void {
  token = null
  read = false
}
