import type { ContactPrivacy, DataStatus, SourceExplanation } from '../lib/api'
import type { DataCategory } from '../wrapped/engine/types'
import { datasetFixture, routeFetch, statusFixture } from './api'

const explanation = (category: DataCategory, title: string): SourceExplanation => ({
  category,
  title,
  summary: `${title} summary`,
  accesses: [`${title} access`],
  why: `${title} why`,
  features: [`${title} feature`],
  os_permission: category === 'contacts' ? 'contacts' : category === 'message_content' ? 'same_as_messages' : 'full_disk_access',
  os_permission_note: 'Full Disk Access is broad; it does not give AppleEcho permission to use other files.',
  needs_message_content: category === 'message_content',
  processing: 'On this Mac only.',
  storage: 'Counts only.',
  revoke: 'Turn it off here.',
  delete: 'Clear generated data.',
  default_enabled: false,
})

export const EXPLANATIONS: SourceExplanation[] = [
  explanation('messages', 'Messages'),
  explanation('facetime', 'FaceTime history'),
  explanation('phone', 'Phone calls'),
  explanation('contacts', 'Contacts'),
  explanation('message_content', 'Message-content analytics (optional)'),
]

/** A small in-memory stand-in for the data API, mirroring the backend's rules. */
export function fakeDataApi(initial: Partial<DataStatus> = {}) {
  let status = statusFixture(initial)
  let generation = 1
  let cleared = 0
  const bump = () => {
    generation += 1
    status = { ...status, generation: `gen-${generation}` }
    return { body: status }
  }
  const contacts: ContactPrivacy = {
    mode: 'synthetic',
    contacts: [
      { contact_id: 6, display_name: 'Sasha Ivanova', rule: null },
      { contact_id: 2, display_name: 'Mira Castellanos', rule: null },
    ],
  }
  const consentRoute = (category: DataCategory) => (init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { enabled: boolean; acknowledged?: boolean; explanation_version?: number }
    if (body.enabled && (!body.acknowledged || body.explanation_version !== status.explanation_version)) {
      return { status: 409, body: { detail: 'Read and confirm the current explanation before enabling this source.', code: 'explanation_not_acknowledged' } }
    }
    if (body.enabled && category === 'message_content' && !status.consent.messages.enabled) {
      return { status: 409, body: { detail: 'Message-content analytics needs Messages enabled first.', code: 'requires_messages' } }
    }
    const consent = { ...status.consent, [category]: body.enabled ? { enabled: true, granted_utc: '2026-12-19T00:00:00+00:00', explanation_version: 1 } : { enabled: false, granted_utc: null, explanation_version: null } }
    if (!body.enabled && category === 'messages') consent.message_content = { enabled: false, granted_utc: null, explanation_version: null }
    status = { ...status, consent }
    return bump()
  }
  const routes: Parameters<typeof routeFetch>[0] = {
    '/api/data/status': () => ({ body: status }),
    '/api/dataset': () =>
      status.records_available ? { body: datasetFixture } : { status: 409, body: { detail: 'Real data is not available yet.', code: 'real_data_unavailable' } },
    '/api/data/sources': { body: EXPLANATIONS },
    '/api/privacy/contacts': () => ({ body: contacts }),
    'PUT /api/data/mode': (init) => {
      const mode = (JSON.parse(String(init.body)) as { mode: 'synthetic' | 'real' }).mode
      status = { ...status, mode, records_available: mode === 'synthetic', blocked_reason: mode === 'real' ? 'phase_3_not_authorized' : null }
      return bump()
    },
    'POST /api/data/consent/revoke-all': () => {
      const off = { enabled: false, granted_utc: null, explanation_version: null }
      status = { ...status, mode: 'synthetic', records_available: true, blocked_reason: null, consent: { messages: off, facetime: off, phone: off, contacts: off, message_content: off } }
      return bump()
    },
    'PUT /api/data/onboarding': (init) => {
      status = { ...status, onboarding_completed: (JSON.parse(String(init.body)) as { completed: boolean }).completed }
      return bump()
    },
    'POST /api/data/clear': () => {
      cleared += 1
      return { body: { cleared: { cached_results: 2 }, status: bump().body } }
    },
    'PUT /api/privacy/contacts/6': (init) => {
      const rule = (JSON.parse(String(init.body)) as { rule: string }).rule
      contacts.contacts[0] = { ...contacts.contacts[0]!, rule: rule === 'none' ? null : (rule as never) }
      bump()
      return { body: contacts }
    },
  }
  for (const category of ['messages', 'facetime', 'phone', 'contacts', 'message_content'] as const) {
    routes[`PUT /api/data/consent/${category}`] = consentRoute(category)
    routes[`PUT /api/data/simulation/${category}`] = (init) => {
      const condition = (JSON.parse(String(init.body)) as { condition: string }).condition
      status = { ...status, simulated_conditions: { ...status.simulated_conditions!, [category]: condition as never } }
      return bump()
    }
  }
  const mock = routeFetch(routes)
  return { mock, get status() { return status }, get cleared() { return cleared } }
}
