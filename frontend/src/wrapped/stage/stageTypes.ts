import type { StagePose } from '../engine/types'

/** Colours the stage reads from the active theme (never a theme id). */
export interface StagePalette {
  rings: readonly [string, string, string]
  core: string
  key: string
  rim: string
}

export interface StageRendererProps {
  pose: StagePose
  /** False while the player is paused or the window hidden: the stage settles, then stops drawing. */
  playing: boolean
  reducedMotion: boolean
  reducedTransparency: boolean
  palette: StagePalette
  /** Device-pixel-ratio cap from the adaptive quality tier. */
  maxDpr: number
  /** WebGL failed or the context was lost: the stage falls back to SVG. */
  onContextLost: () => void
  /** Called once, after the first frame is drawn (startup-latency measurement). */
  onFirstFrame?: () => void
}
