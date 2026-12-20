import { createContext, use } from 'react'

import type { DataStatus } from '../lib/api'

/**
 * The active data mode, source states and data generation, shared by every screen
 * (docs/DATA_ACCESS.md). The mode is always on screen (DataModeBadge), and anything fetched from
 * the API is keyed by `generation`: a mode, consent or simulation change produces a new
 * generation, so results computed under the old one are fetched again, never reused.
 */
export type DataStatusState =
  | { status: 'loading' }
  | { status: 'ready'; data: DataStatus }
  | { status: 'error'; message: string; sessionExpired: boolean }

export interface DataStatusValue {
  state: DataStatusState
  /** The current generation, or null until the status has loaded. */
  generation: string | null
  /** Fetch the status again. */
  refresh: () => void
  /** Run a change (an API call that answers with the new status) and adopt its result. */
  apply: (change: () => Promise<DataStatus>) => Promise<void>
}

export const DataStatusContext = createContext<DataStatusValue>({
  state: { status: 'loading' },
  generation: null,
  refresh: () => {},
  apply: async () => {},
})

export function useDataStatus(): DataStatusValue {
  return use(DataStatusContext)
}
