import { describe, expect, it } from 'vitest'

import { candidates, type LabelItem, labelOverlap, layoutLabels } from './labelLayout'

const item = (id: number, x: number, y: number, radius = 30): LabelItem => ({ id, x, y, radius, width: 150, height: 28 })

describe('Inner Circle label layout', () => {
  it('keeps a label below its sphere when nothing is in the way', () => {
    const [placement] = layoutLabels([item(1, 0, 0)])
    expect(placement).toMatchObject({ side: 'below', overlap: 0 })
    expect(placement?.dy).toBe(candidates(item(1, 0, 0))[0]?.dy)
  })

  it('moves a label that would cover another sphere', () => {
    const items = [item(1, 0, 0), item(2, 10, 60)] // sphere 2 sits right where label 1 wants to be
    const [first] = layoutLabels(items)
    expect(first?.side).toBe('above')
    const top = (first?.dy ?? 0) + 0
    expect(top + 28).toBeLessThanOrEqual(-30) // entirely above sphere 1, clear of sphere 2
  })

  it('removes label overlap in a crowded five-sphere arrangement', () => {
    const items = [item(1, 0, 0, 40), item(2, 40, 30), item(3, -40, 35), item(4, 20, 80), item(5, -10, 110)]
    const naive = items.map((i) => ({ id: i.id, dy: i.radius + 8, side: 'below' as const, overlap: 0 }))
    const placed = layoutLabels(items)
    expect(labelOverlap(items, naive)).toBeGreaterThan(0)
    expect(labelOverlap(items, placed)).toBeLessThan(labelOverlap(items, naive) * 0.25)
  })

  it('is deterministic, and labels with nothing in the way stay below', () => {
    const items = [item(1, 0, 0), item(2, 10, 60), item(3, 400, 0)]
    expect(layoutLabels(items)).toEqual(layoutLabels(items))
    expect(layoutLabels(items)[2]).toMatchObject({ side: 'below', overlap: 0 })
  })
})
