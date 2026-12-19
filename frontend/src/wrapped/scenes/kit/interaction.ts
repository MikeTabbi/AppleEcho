import { createContext, use, useEffect } from 'react'

import type { PauseReason } from '../../engine/player'

/** Lets a scene pause the story while an interactive statistic or overlay is open. */
export interface SceneInteraction {
  pause: (reason: Extract<PauseReason, 'interaction' | 'overlay'>) => void
  resume: (reason: Extract<PauseReason, 'interaction' | 'overlay'>) => void
}

export const SceneInteractionContext = createContext<SceneInteraction>({
  pause: () => {},
  resume: () => {},
})

export function useSceneInteraction(): SceneInteraction {
  return use(SceneInteractionContext)
}

/**
 * Pauses the story while `open` is true and resumes when it closes or the scene unmounts, so the
 * playback position is kept exactly where the user left it.
 */
export function useInteractionPause(open: boolean, reason: 'interaction' | 'overlay' = 'interaction') {
  const { pause, resume } = useSceneInteraction()
  useEffect(() => {
    if (!open) return
    pause(reason)
    return () => resume(reason)
  }, [open, reason, pause, resume])
}
