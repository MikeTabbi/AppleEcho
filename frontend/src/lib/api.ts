import type { Completeness, DataCategory, PermissionState, SourceStatus, WrappedInput } from '../wrapped/engine/types'
import { authorization } from './session'

/**
 * Client for AppleEcho's local API (FastAPI on 127.0.0.1, proxied by Vite under /api).
 * Types mirror the backend's Pydantic models (store/dataset_info.py, api/data.py, api/privacy.py,
 * consent/). Every request carries the per-launch session token (src/lib/session.ts).
 */

export interface DatasetCounts {
  contacts: number
  conversations: number
  group_conversations: number
  messages: number
  calls: number
}

export interface DatasetInfo {
  source: 'synthetic' | 'apple-local'
  is_synthetic: boolean
  schema_version: number
  generator: string | null
  generator_version: string | null
  seed: number | null
  fingerprint: string | null
  timezone: string
  years: number[]
  first_event_local: string | null
  last_event_local: string | null
  counts: DatasetCounts
}

export type DataMode = 'synthetic' | 'real'
export type SimulatedCondition = 'not_determined' | 'granted' | 'denied' | 'source_missing' | 'source_error'
export type ContactRule = 'hide_name' | 'hide_identity' | 'exclude_individual' | 'exclude_all'

export interface SourceState {
  category: DataCategory
  status: SourceStatus
  reason: string
  permission: PermissionState
  completeness: Completeness
  consented: boolean
  provider: string
  simulated: boolean
}

export interface CategoryConsent {
  enabled: boolean
  granted_utc: string | null
  explanation_version: number | null
}

/** Consent counts only if it was given to the explanation version the API shows now. */
export function isConsentCurrent(consent: CategoryConsent, currentVersion: number): boolean {
  return consent.enabled && consent.explanation_version === currentVersion
}

export interface DataStatus {
  mode: DataMode
  generation: string
  records_available: boolean
  blocked_reason: string | null
  real_data_extraction_enabled: boolean
  simulate_permissions: boolean
  onboarding_completed: boolean
  state_load_error: string | null
  explanation_version: number
  sources: SourceState[]
  consent: Record<DataCategory, CategoryConsent>
  simulated_conditions: Record<DataCategory, SimulatedCondition> | null
  synthetic_preview: { disabled: DataCategory[]; text_analytics: boolean }
}

export interface SourceExplanation {
  category: DataCategory
  title: string
  summary: string
  accesses: string[]
  why: string
  features: string[]
  os_permission: 'full_disk_access' | 'contacts' | 'same_as_messages'
  os_permission_note: string
  needs_message_content: boolean
  processing: string
  storage: string
  revoke: string
  delete: string
  default_enabled: boolean
}

export interface ContactPrivacy {
  mode: DataMode
  contacts: { contact_id: number; display_name: string | null; rule: ContactRule | null }[]
}

export class ApiError extends Error {
  readonly status: number
  /** The API's stable error code (for example `auth_required`), when it sent one. */
  readonly code: string | null

  constructor(status: number, message: string, code: string | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }

  /** The page's token is missing or from an earlier launch of the API: reload to get a new one. */
  get sessionExpired(): boolean {
    return this.status === 401
  }
}

async function toError(response: Response): Promise<ApiError> {
  let detail = `Request failed with status ${response.status}`
  let code: string | null = null
  try {
    const body: unknown = await response.json()
    if (body && typeof body === 'object') {
      const record = body as Record<string, unknown>
      if (typeof record.detail === 'string') detail = record.detail
      if (typeof record.code === 'string') code = record.code
    }
  } catch {
    // Not JSON (for example, the dev proxy reporting that the backend is down).
  }
  if (response.status === 401) detail = 'This page’s session has ended. Reload the page to reconnect.'
  return new ApiError(response.status, detail, code)
}

async function request<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const method = init.method ?? 'GET'
  const headers: Record<string, string> = { Accept: 'application/json', ...authorization() }
  if (method !== 'GET') headers['Content-Type'] = 'application/json'
  const response = await fetch(path, {
    method,
    headers,
    signal: init.signal,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    credentials: 'omit',
    cache: 'no-store',
  })
  if (!response.ok) throw await toError(response)
  return (await response.json()) as T
}

export const fetchDataset = (signal?: AbortSignal) => request<DatasetInfo>('/api/dataset', { signal })
export const fetchWrapped = (year: number, signal?: AbortSignal) => request<WrappedInput>(`/api/wrapped/${year}`, { signal })
export const fetchDataStatus = (signal?: AbortSignal) => request<DataStatus>('/api/data/status', { signal })
export const fetchSourceExplanations = (signal?: AbortSignal) => request<SourceExplanation[]>('/api/data/sources', { signal })
export const fetchContactPrivacy = (signal?: AbortSignal) => request<ContactPrivacy>('/api/privacy/contacts', { signal })

export const setDataMode = (mode: DataMode) => request<DataStatus>('/api/data/mode', { method: 'PUT', body: { mode } })
export const setConsent = (category: DataCategory, enabled: boolean, explanationVersion?: number) =>
  request<DataStatus>(`/api/data/consent/${category}`, {
    method: 'PUT',
    body: enabled ? { enabled, acknowledged: true, explanation_version: explanationVersion } : { enabled },
  })
export const revokeAllConsent = () => request<DataStatus>('/api/data/consent/revoke-all', { method: 'POST', body: {} })
export const setSimulatedCondition = (category: DataCategory, condition: SimulatedCondition) =>
  request<DataStatus>(`/api/data/simulation/${category}`, { method: 'PUT', body: { condition } })
export const setSyntheticPreview = (disabled: DataCategory[], textAnalytics: boolean) =>
  request<DataStatus>('/api/data/synthetic-preview', { method: 'PUT', body: { disabled, text_analytics: textAnalytics } })
export const setOnboardingCompleted = (completed: boolean) =>
  request<DataStatus>('/api/data/onboarding', { method: 'PUT', body: { completed } })
export const clearGeneratedData = () =>
  request<{ cleared: Record<string, number>; status: DataStatus }>('/api/data/clear', { method: 'POST', body: { scope: 'generated' } })
export const setContactRule = (contactId: number, rule: ContactRule | 'none') =>
  request<ContactPrivacy>(`/api/privacy/contacts/${contactId}`, { method: 'PUT', body: { rule } })
