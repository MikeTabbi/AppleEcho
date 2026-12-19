import { describe, expect, it } from 'vitest'

import type { StagePose } from '../engine/types'
import { distanceToTarget, emptyStage, orbitLayout, poseTarget, projectRing, stepStage, type StageState } from './rings'

const POSES: StagePose[] = ['echo', 'gather', 'clock', 'orbits', 'emblem', 'fold']

function advance(state: StageState, pose: StagePose, seconds: number, dt: number, reduced = false) {
  let s = state
  let t = 0
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    t += dt
    s = stepStage(s, poseTarget(pose, 1.6), dt, t, reduced)
  }
  return s
}

describe('echo stage poses', () => {
  it('every pose is fully defined and finite, wide and tall', () => {
    for (const pose of POSES) {
      for (const aspect of [1.6, 0.46]) {
        const target = poseTarget(pose, aspect)
        const values = [...target.rings.flatMap((r) => Object.values(r)), ...Object.values(target.core)]
        expect(values.every(Number.isFinite)).toBe(true)
      }
    }
  })

  it('settles on each pose within a few seconds', () => {
    for (const pose of POSES) {
      const s = advance(emptyStage(), pose, 4, 1 / 60)
      expect(distanceToTarget(s, poseTarget(pose, 1.6))).toBeLessThan(0.01)
    }
  })

  it('moves the same at 120 Hz and 60 Hz (time-based, not per frame)', () => {
    const fast = advance(emptyStage(), 'orbits', 1, 1 / 120)
    const slow = advance(emptyStage(), 'orbits', 1, 1 / 60)
    expect(fast.rings[2].r).toBeCloseTo(slow.rings[2].r, 6)
    expect(fast.core.opacity).toBeCloseTo(slow.core.opacity, 6)
  })

  it('stays stable under rapid skipping: retargeting mid-move never overshoots or produces NaN', () => {
    let s = emptyStage()
    let t = 0
    for (let i = 0; i < 300; i++) {
      const pose = POSES[Math.floor(i / 7) % POSES.length] as StagePose
      t += 1 / 60
      s = stepStage(s, poseTarget(pose, 1.6), 1 / 60, t, false)
      for (const ring of s.rings) {
        expect(Number.isFinite(ring.r)).toBe(true)
        expect(ring.opacity).toBeGreaterThanOrEqual(0)
        expect(ring.opacity).toBeLessThanOrEqual(1)
      }
    }
  })

  it('clamps a huge frame so a stalled tab does not teleport the rings', () => {
    const s = stepStage(emptyStage(), poseTarget('clock', 1.6), 10, 10, false)
    expect(distanceToTarget(s, poseTarget('clock', 1.6))).toBeGreaterThan(0.01)
  })

  it('under reduced motion jumps geometry to the pose and only fades opacity', () => {
    const s = stepStage(emptyStage(), poseTarget('clock', 1.6), 1 / 60, 0, true)
    const target = poseTarget('clock', 1.6)
    expect(s.rings[0].r).toBe(target.rings[0].r)
    expect(s.rings[0].opacity).toBeLessThan(target.rings[0].opacity)
  })

  it('projects the orbit rings exactly where the contact spheres ride', () => {
    const layout = orbitLayout(1.6)
    const target = poseTarget('orbits', 1.6)
    const ellipse = projectRing(target.rings[1])
    expect(ellipse.rx).toBeCloseTo(layout.radii[1])
    expect(ellipse.ry).toBeCloseTo(layout.radii[1] * Math.cos(layout.tilt))
  })
})
