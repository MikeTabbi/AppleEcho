import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'

import { ApiError, type DataStatus, fetchDataStatus } from '../lib/api'
import { DataStatusContext, type DataStatusState, type DataStatusValue } from './status'

function toState(error: unknown): DataStatusState {
  return {
    status: 'error',
    message: error instanceof Error ? error.message : String(error),
    sessionExpired: error instanceof ApiError && error.sessionExpired,
  }
}

export function DataStatusProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DataStatusState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchDataStatus(controller.signal).then(
      (data) => setState({ status: 'ready', data }),
      (error: unknown) => {
        if (!controller.signal.aborted) setState(toState(error))
      },
    )
    return () => controller.abort()
  }, [attempt])

  const refresh = useCallback(() => setAttempt((n) => n + 1), [])
  const apply = useCallback(async (change: () => Promise<DataStatus>) => {
    try {
      const data = await change()
      setState({ status: 'ready', data })
    } catch (error) {
      if (error instanceof ApiError && error.sessionExpired) setState(toState(error))
      throw error
    }
  }, [])

  const value = useMemo<DataStatusValue>(
    () => ({ state, generation: state.status === 'ready' ? state.data.generation : null, refresh, apply }),
    [state, refresh, apply],
  )
  return <DataStatusContext value={value}>{children}</DataStatusContext>
}
