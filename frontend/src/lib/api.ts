import type { WrappedInput } from '../wrapped/engine/types'

/**
 * Client for AppleEcho's local API (FastAPI on 127.0.0.1, proxied by Vite under /api).
 * Types mirror the backend's Pydantic models in backend/src/appleecho/store/dataset_info.py.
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

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function errorDetail(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json()
    if (body && typeof body === 'object' && 'detail' in body && typeof body.detail === 'string') {
      return body.detail
    }
  } catch {
    // Not JSON (for example, the dev proxy reporting that the backend is down).
  }
  return `Request failed with status ${response.status}`
}

export async function fetchDataset(signal?: AbortSignal): Promise<DatasetInfo> {
  const response = await fetch('/api/dataset', { signal, headers: { Accept: 'application/json' } })
  if (!response.ok) throw new ApiError(response.status, await errorDetail(response))
  return (await response.json()) as DatasetInfo
}

export async function fetchWrapped(year: number, signal?: AbortSignal): Promise<WrappedInput> {
  const response = await fetch(`/api/wrapped/${year}`, { signal, headers: { Accept: 'application/json' } })
  if (!response.ok) throw new ApiError(response.status, await errorDetail(response))
  return (await response.json()) as WrappedInput
}
