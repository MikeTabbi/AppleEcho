import { vi } from 'vitest'

import type { DatasetInfo, DataStatus } from '../lib/api'
import { resetSessionForTests } from '../lib/session'

/** A fake 256-bit token, as the dev server would inject it. Fictional, test-only. */
export const TEST_TOKEN = 'test-token-0123456789abcdefghijklmnopqrstuvwxyzABCD'

/** Put the session element in the page, as the dev server's document would have it. */
export function installSession(token: string | null = TEST_TOKEN): void {
  resetSessionForTests()
  document.getElementById('appleecho-session')?.remove()
  if (token === null) return
  const el = document.createElement('script')
  el.type = 'application/json'
  el.id = 'appleecho-session'
  el.textContent = JSON.stringify({ token })
  document.head.append(el)
}

type Handler = (init: RequestInit) => { status?: number; body: unknown } | Promise<{ status?: number; body: unknown }>

/** Answer fetch by path. Unknown paths answer 404, so a test never silently hits the network. */
export function routeFetch(routes: Record<string, Handler | { status?: number; body: unknown }>) {
  const mock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = String(input)
    const route = routes[`${init.method ?? 'GET'} ${path}`] ?? routes[path]
    if (!route) return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 })
    const result = typeof route === 'function' ? await route(init) : route
    const body = typeof result.body === 'string' ? result.body : JSON.stringify(result.body)
    return new Response(body, { status: result.status ?? 200 })
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

export const datasetFixture: DatasetInfo = {
  source: 'synthetic',
  is_synthetic: true,
  schema_version: 1,
  generator: 'appleecho.synthetic',
  generator_version: '1',
  seed: 2026,
  fingerprint: '0123456789abcdef',
  timezone: 'America/New_York',
  years: [2025, 2026],
  first_event_local: '2025-01-01T00:04:10-05:00',
  last_event_local: '2026-12-31T23:40:00-05:00',
  counts: { contacts: 32, conversations: 37, group_conversations: 5, messages: 32356, calls: 1934 },
}

const off = { enabled: false, granted_utc: null, explanation_version: null }

export function statusFixture(overrides: Partial<DataStatus> = {}): DataStatus {
  return {
    mode: 'synthetic',
    generation: 'gen-synthetic-1',
    records_available: true,
    blocked_reason: null,
    real_data_extraction_enabled: false,
    simulate_permissions: true,
    onboarding_completed: false,
    state_load_error: null,
    explanation_version: 1,
    sources: (['messages', 'facetime', 'phone', 'contacts', 'message_content'] as const).map((category) => ({
      category,
      status: category === 'message_content' ? 'disabled' : 'available',
      reason: category === 'message_content' ? 'message_content_off' : 'scope',
      permission: 'not_required',
      completeness: 'complete',
      consented: true,
      provider: 'synthetic',
      simulated: category === 'message_content',
    })),
    consent: { messages: off, facetime: off, phone: off, contacts: off, message_content: off },
    simulated_conditions: {
      messages: 'not_determined',
      facetime: 'not_determined',
      phone: 'not_determined',
      contacts: 'not_determined',
      message_content: 'not_determined',
    },
    synthetic_preview: { disabled: [], text_analytics: false },
    ...overrides,
  }
}
