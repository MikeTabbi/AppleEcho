import { describe, expect, it } from 'vitest'

import { createQualityMonitor, percentile } from './quality'

const feed = (monitor: ReturnType<typeof createQualityMonitor>, ms: number, frames: number, start: number) => {
  let result = null
  for (let i = 0; i < frames; i++) result = monitor.sample(ms, start + i * ms) ?? result
  return result
}

describe('adaptive quality', () => {
  it('computes percentiles', () => {
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10)
    expect(percentile([5, 1, 3], 50)).toBe(3)
    expect(percentile([], 95)).toBe(0)
  })

  it('stays at full quality while frames are inside the budget (120 Hz)', () => {
    const m = createQualityMonitor()
    expect(feed(m, 8.3, 600, 0)).toBeNull()
    expect(m.tier()).toBe(0)
  })

  it('steps down when the 95th percentile misses 60 fps', () => {
    const m = createQualityMonitor()
    expect(feed(m, 25, 120, 10_000)).toBe(1)
  })

  it('waits for the cooldown before changing again (hysteresis)', () => {
    const m = createQualityMonitor()
    feed(m, 25, 120, 10_000)
    expect(feed(m, 25, 120, 10_000 + 120 * 25)).toBeNull() // only 3 s later
    expect(feed(m, 25, 120, 20_000)).toBe(2)
  })

  it('steps back up only on a clearly healthy window', () => {
    const m = createQualityMonitor(2)
    expect(feed(m, 14, 120, 10_000)).toBeNull() // fine, but not clearly healthy
    expect(feed(m, 8.3, 120, 20_000)).toBe(1)
  })

  it('ignores pauses longer than 100 ms', () => {
    const m = createQualityMonitor()
    expect(feed(m, 500, 300, 10_000)).toBeNull()
  })
})
