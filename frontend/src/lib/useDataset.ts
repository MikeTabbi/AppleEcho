import { useEffect, useState } from 'react'

import { useDataStatus } from '../data/status'
import { type DatasetInfo, fetchDataset } from './api'

export type DatasetState =
  | { status: 'loading' }
  | { status: 'ready'; data: DatasetInfo }
  | { status: 'error'; message: string }

/**
 * The active dataset's provenance. Every screen that shows numbers must show where they came from.
 * Fetched again whenever the data generation changes, so a mode switch never leaves the previous
 * mode's dataset on screen.
 */
export function useDataset(): DatasetState {
  const { state: status, generation } = useDataStatus()
  const [result, setResult] = useState<{ generation: string; state: DatasetState } | null>(null)
  const blocked = status.status === 'ready' && !status.data.records_available

  useEffect(() => {
    if (generation === null || blocked) return
    const controller = new AbortController()
    fetchDataset(controller.signal).then(
      (data) => setResult({ generation, state: { status: 'ready', data } }),
      (error: unknown) => {
        if (controller.signal.aborted) return
        setResult({ generation, state: { status: 'error', message: error instanceof Error ? error.message : String(error) } })
      },
    )
    return () => controller.abort()
  }, [generation, blocked])

  if (status.status === 'error') return { status: 'error', message: status.message }
  if (blocked) return { status: 'error', message: blockedMessage(status.data.mode, status.data.blocked_reason) }
  // A result from an earlier generation is never shown as current.
  if (!result || result.generation !== generation) return { status: 'loading' }
  return result.state
}

export function blockedMessage(mode: string, reason: string | null): string {
  if (mode === 'real') return 'Real data is not available yet. Return to synthetic mode to explore AppleEcho'
  if (reason === 'no_usable_sources') return 'Every data source is turned off in the synthetic preview'
  return 'No records are available'
}
