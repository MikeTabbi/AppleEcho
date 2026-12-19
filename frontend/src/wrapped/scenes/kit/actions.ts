import { createContext, use } from 'react'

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
}

export const PlayerActionsContext = createContext<PlayerActions>({
  begin: () => {},
  replay: () => {},
  overview: () => {},
  selectYear: () => {},
  openExportPreview: () => {},
  portal: null,
  years: [],
})

export function usePlayerActions(): PlayerActions {
  return use(PlayerActionsContext)
}
