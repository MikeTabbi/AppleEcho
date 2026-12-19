import { useEffect, useId, useLayoutEffect, useRef } from 'react'

import type { StageRendererProps } from './stageTypes'
import {
  distanceToTarget,
  emptyStage,
  poseTarget,
  projectRing,
  type StageState,
} from './rings'
import { stepStage } from './rings'

const STROKES = [0.026, 0.019, 0.013] // stroke width relative to the stage unit

/**
 * The echo stage in SVG: the WebGL fallback, and the reference in the renderer comparison
 * (ADR 0009). Same pose maths as the WebGL stage, drawn as ellipses with a soft glow pass.
 * Attributes are written directly each frame (no React render per frame).
 */
export default function EchoStage2D({
  pose,
  playing,
  reducedMotion,
  palette,
  onFirstFrame,
}: StageRendererProps) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const svgRef = useRef<SVGSVGElement>(null)
  const live = useRef({ pose, playing, reducedMotion })
  useLayoutEffect(() => {
    live.current = { pose, playing, reducedMotion }
  })
  const kick = useRef<() => void>(() => {})

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const ringEls = Array.from(svg.querySelectorAll<SVGEllipseElement>('[data-ring]'))
    const glowEls = Array.from(svg.querySelectorAll<SVGEllipseElement>('[data-glow]'))
    const coreEl = svg.querySelector<SVGCircleElement>('[data-core]')
    const haloEl = svg.querySelector<SVGCircleElement>('[data-halo]')
    let state: StageState = emptyStage()
    let stageTime = 0
    let frame = 0
    let last: number | null = null
    let first = true
    let width = 1
    let height = 1

    const draw = (dt: number) => {
      const target = poseTarget(live.current.pose, width / height)
      stageTime += dt
      state = stepStage(state, target, dt, stageTime, live.current.reducedMotion)
      const u = Math.min(width, height) / 2
      state.rings.forEach((ring, i) => {
        const p = projectRing(ring)
        const attrs = {
          cx: String(width / 2 + p.cx * u),
          cy: String(height / 2 + p.cy * u),
          rx: String(p.rx * u),
          ry: String(p.ry * u),
          transform: `rotate(${(p.rotate * 180) / Math.PI} ${width / 2 + p.cx * u} ${height / 2 + p.cy * u})`,
        }
        for (const el of [ringEls[i], glowEls[i]]) {
          if (!el) continue
          for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value)
        }
        ringEls[i]?.setAttribute('stroke-width', String((STROKES[i] ?? 0.01) * u * Math.max(ring.r, 0.2)))
        ringEls[i]?.setAttribute('opacity', String(ring.opacity))
        glowEls[i]?.setAttribute('stroke-width', String((STROKES[i] ?? 0.01) * u * 4))
        glowEls[i]?.setAttribute('opacity', String(ring.opacity * 0.22))
      })
      const cx = String(width / 2 + state.core.x * u)
      const cy = String(height / 2 + state.core.y * u)
      coreEl?.setAttribute('cx', cx)
      coreEl?.setAttribute('cy', cy)
      coreEl?.setAttribute('r', String(Math.max(state.core.r, 0) * u))
      coreEl?.setAttribute('opacity', String(state.core.opacity))
      haloEl?.setAttribute('cx', cx)
      haloEl?.setAttribute('cy', cy)
      haloEl?.setAttribute('r', String(Math.max(state.core.r, 0) * u * 3.2))
      haloEl?.setAttribute('opacity', String(state.core.opacity * 0.6))
      if (first) {
        first = false
        onFirstFrame?.()
      }
      const handedOff = distanceToTarget(state, target) < 0.0005
      // Still: nothing left to draw even while playing (no idle swing, or reduced motion).
      return { handedOff, still: handedOff && (live.current.reducedMotion || target.life.swing === 0) }
    }

    const loop = (now: number) => {
      frame = 0
      const dt = last === null ? 0 : (now - last) / 1000
      last = now
      const { handedOff, still } = draw(dt)
      // Playing: keep the idle swing alive. Paused: finish the pose hand-off, then stop drawing.
      if (live.current.playing ? !still : !handedOff) {
        frame = requestAnimationFrame(loop)
      } else {
        last = null
      }
    }
    const start = () => {
      if (!frame) frame = requestAnimationFrame(loop)
    }
    kick.current = start
    const observer = new ResizeObserver(() => {
      width = Math.max(1, svg.clientWidth)
      height = Math.max(1, svg.clientHeight)
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
      if (!frame) draw(0)
    })
    observer.observe(svg)
    start()
    return () => {
      cancelAnimationFrame(frame)
      kick.current = () => {}
      observer.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    kick.current()
  }, [pose, playing, reducedMotion])

  const [a, b, c] = palette.rings
  return (
    <svg ref={svgRef} aria-hidden className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`${id}-ring`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="0.55" stopColor={b} />
          <stop offset="1" stopColor={c} />
        </linearGradient>
        <radialGradient id={`${id}-core`}>
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor={palette.core} />
          <stop offset="1" stopColor={a} />
        </radialGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" stopColor={palette.core} stopOpacity="0.55" />
          <stop offset="1" stopColor={palette.core} stopOpacity="0" />
        </radialGradient>
      </defs>
      <g fill="none" stroke={`url(#${id}-ring)`} strokeLinecap="round">
        {[0, 1, 2].map((i) => (
          <ellipse key={`g${i}`} data-glow opacity="0" />
        ))}
        {[0, 1, 2].map((i) => (
          <ellipse key={`r${i}`} data-ring opacity="0" />
        ))}
      </g>
      <circle data-halo fill={`url(#${id}-halo)`} opacity="0" />
      <circle data-core fill={`url(#${id}-core)`} opacity="0" />
    </svg>
  )
}
