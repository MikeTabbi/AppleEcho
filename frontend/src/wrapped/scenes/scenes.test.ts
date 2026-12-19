import { describe, expect, it } from 'vitest'

import { orbitPoint } from './innerCircleMath'
import { makeParticles, particlePosition } from './conversations/particles'
import { spiralTurns } from './facetimeMath'
import { beat, springCurve } from './kit/timeline'
import { orbitLayout } from '../stage/rings'

describe('scene timelines', () => {
  it('beats are clamped to [0, 1]', () => {
    expect(beat(-1, 0, 1)).toBe(0)
    expect(beat(5, 0, 1)).toBe(1)
    expect(beat(0.5, 0, 1)).toBeGreaterThan(0)
  })

  it('the spring curve starts at 0, lands on 1 and overshoots only a little', () => {
    const curve = springCurve(0.35)
    expect(curve(0)).toBe(0)
    expect(curve(1)).toBe(1)
    const peak = Math.max(...Array.from({ length: 100 }, (_, i) => curve(i / 100)))
    expect(peak).toBeGreaterThan(1)
    expect(peak).toBeLessThan(1.15)
  })
})

describe('A Year of Conversations particles', () => {
  it('are seeded: a replay draws the same field', () => {
    expect(makeParticles(7, 200, 0.45, 1.6, 1)).toEqual(makeParticles(7, 200, 0.45, 1.6, 1))
  })

  it('split in the real proportion of sent to received', () => {
    const ps = makeParticles(7, 1000, 7952 / 17809, 1.6, 1)
    expect(ps.filter((p) => p.sent).length).toBe(Math.round(1000 * (7952 / 17809)))
  })

  it('part into received on the left and sent on the right when the breakdown opens', () => {
    const ps = makeParticles(3, 300, 0.45, 1.6, 1)
    for (const p of ps) {
      const { x } = particlePosition(p, 30, 1, false)
      expect(p.sent ? x > 0 : x < 0).toBe(true)
    }
  })
})

describe('FaceTime spiral', () => {
  it('turns once per 24 hours of calls, capped for readability', () => {
    expect(spiralTurns(559175)).toBeCloseTo(6.472, 3)
    expect(spiralTurns(86400 * 40)).toBe(12)
    expect(spiralTurns(-1)).toBe(0)
  })
})

describe('Inner Circle orbits', () => {
  it('keeps every sphere on its drawn orbit ellipse', () => {
    const layout = orbitLayout(1.6)
    for (let rank = 1; rank <= 5; rank++) {
      const p = orbitPoint(rank, 20, 1.6, false)
      const dx = p.x - layout.cx
      const dy = (p.y - layout.cy) / Math.cos(layout.tilt)
      const r = Math.hypot(dx, dy)
      expect(layout.radii.some((radius) => Math.abs(radius - r) < 1e-9)).toBe(true)
    }
  })

  it('holds still under reduced motion', () => {
    expect(orbitPoint(1, 2, 1.6, true)).toEqual(orbitPoint(1, 40, 1.6, true))
  })
})
