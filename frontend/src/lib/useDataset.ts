import { useEffect, useState } from 'react'

import { type DatasetInfo, fetchDataset } from './api'

export type DatasetState =
  | { status: 'loading' }
  | { status: 'ready'; data: DatasetInfo }
  | { status: 'error'; message: string }

/** The active dataset's provenance. Every screen that shows numbers must show where they came from. */
export function useDataset(): DatasetState {
  const [state, setState] = useState<DatasetState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    fetchDataset(controller.signal).then(
      (data) => setState({ status: 'ready', data }),
      (error: unknown) => {
        if (controller.signal.aborted) return
        setState({ status: 'error', message: error instanceof Error ? error.message : String(error) })
      },
    )
    return () => controller.abort()
  }, [])

  return state
}
