import { lazy, Suspense, useCallback, useMemo, useState } from 'react'

import { useEchoDesign } from '../../design/provider/context'
import { layers } from '../../design/tokens/layers'
import type { StagePose } from '../engine/types'
import EchoStage2D from './EchoStage2D'
import type { StagePalette } from './stageTypes'
import { type RendererChoice, webglAvailable } from './webgl'

// three.js is downloaded only when Wrapped opens with WebGL available (never for the Design Lab).
const EchoStage3D = lazy(() => import('./EchoStage3D'))

interface EchoStageProps {
  pose: StagePose
  playing: boolean
  maxDpr: number
  /** Forced renderer (experiment or QA); otherwise WebGL when available. */
  preferred?: RendererChoice | null
  onRenderer?: (renderer: RendererChoice) => void
  onFirstFrame?: () => void
}

/**
 * The persistent echo object behind every scene: the shared element of the story. It sits at the
 * `scene3d` layer, is decorative (aria-hidden), and renders in WebGL with an SVG fallback.
 */
export function EchoStage({ pose, playing, maxDpr, preferred, onRenderer, onFirstFrame }: EchoStageProps) {
  const { theme, accessibility } = useEchoDesign()
  const [lost, setLost] = useState(false)
  const wanted = preferred ?? (webglAvailable() ? 'webgl' : 'svg')
  const renderer: RendererChoice = !lost && wanted !== 'svg' && webglAvailable() ? wanted : 'svg'

  const palette = useMemo<StagePalette>(
    () => ({
      rings: [theme.color.accent, theme.color.accentSoft, theme.color.accentAlt],
      core: theme.color.glow,
      key: theme.lighting.key,
      rim: theme.lighting.rim,
    }),
    [theme],
  )
  const onContextLost = useCallback(() => setLost(true), [])
  const notified = useCallback(() => {
    onRenderer?.(renderer)
    onFirstFrame?.()
  }, [onRenderer, onFirstFrame, renderer])

  const props = {
    pose,
    playing,
    reducedMotion: accessibility.reduceMotion,
    reducedTransparency: accessibility.reduceTransparency || accessibility.increaseContrast,
    palette,
    maxDpr,
    onContextLost,
    onFirstFrame: notified,
  }
  return (
    <div
      className="pointer-events-none absolute inset-0"
      style={{ zIndex: layers.scene3d }}
      data-renderer={renderer}
      data-testid="echo-stage"
    >
      {renderer === 'webgl' ? (
        <Suspense fallback={null}>
          <EchoStage3D {...props} />
        </Suspense>
      ) : (
        <EchoStage2D {...props} />
      )}
    </div>
  )
}
