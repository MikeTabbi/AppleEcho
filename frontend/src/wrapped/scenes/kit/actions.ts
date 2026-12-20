import { createContext, use } from 'react'

import type { StoryPlan } from '../../engine/types'

/** Player commands a scene may offer as buttons (Begin, year choice, replay, export preview). */
export interface PlayerActions {
  begin: () => void
  replay: () => void
  overview: () => void
  selectYear: (year: number) => void
  openExportPreview: () => void
  /** The player root: dialogs render inside it so they stay visible in full screen. */
  portal: Element | null
  years: readonly number[]
  /** Scenes the plan left out, and why (shown in "About this recap"). */
  skipped: StoryPlan['skipped']
}

export const PlayerActionsContext = createContext<PlayerActions>({
  begin: () => {},
  replay: () => {},
  overview: () => {},
  selectYear: () => {},
  openExportPreview: () => {},
  portal: null,
  years: [],
  skipped: [],
})

export function usePlayerActions(): PlayerActions {
  return use(PlayerActionsContext)
}
