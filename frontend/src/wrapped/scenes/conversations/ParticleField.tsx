import type { MotionValue } from 'motion/react'
import { useEffect, useMemo, useRef } from 'react'

import { useStageGeometry } from '../kit/geometry'
import { makeParticles, particlePosition } from './particles'

interface ParticleFieldProps {
  time: MotionValue<number>
  split: MotionValue<number>
  seed: number
  count: number
  sentShare: number
  reduced: boolean
  maxDpr: number
}

function cssColor(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

/**
 * Canvas 2D: one draw surface instead of hundreds of DOM nodes. Draws only when the scene clock or
 * the split changes, so a paused story costs nothing.
 */
export function ParticleField({ time, split, seed, count, sentShare, reduced, maxDpr }: ParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const geometry = useStageGeometry()
  const particles = useMemo(
    () => makeParticles(seed, count, sentShare, geometry.width / 2 / geometry.u, geometry.height / 2 / geometry.u),
    [seed, count, sentShare, geometry],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr)
    const { width, height, u } = geometry
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    const sentColor = cssColor('--ae-accent', '#7c8cff')
    const receivedColor = cssColor('--ae-accent-alt', '#3fe0f0')
    const glow = cssColor('--ae-glow', '#ffffff')
    let frame = 0

    const draw = () => {
      frame = 0
      const t = time.get()
      const s = split.get()
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      ctx.globalCompositeOperation = 'lighter'
      for (const p of particles) {
        const { x, y, alpha } = particlePosition(p, t, s, reduced)
        if (alpha <= 0.01) continue
        const px = width / 2 + x * u
        const py = height / 2 + y * u
        ctx.globalAlpha = alpha * 0.85
        ctx.fillStyle = p.sent ? sentColor : receivedColor
        ctx.beginPath()
        ctx.arc(px, py, p.size * 1.4, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = alpha * 0.18
        ctx.fillStyle = glow
        ctx.beginPath()
        ctx.arc(px, py, p.size * 4, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }
    // Coalesce clock and split changes into at most one draw per frame.
    const request = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    draw()
    const offTime = time.on('change', request)
    const offSplit = split.on('change', request)
    return () => {
      offTime()
      offSplit()
      cancelAnimationFrame(frame)
    }
  }, [time, split, particles, geometry, reduced, maxDpr])

  return <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full" />
}
