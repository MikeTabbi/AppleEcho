import { describe, expect, it } from 'vitest'

import { initialPlayerState, isIdle, MAX_TICK_SECONDS, playerReducer, type PlayerEvent, type PlayerState } from './player'

const DURATIONS = [10, 12, 8] as const
const run = (events: PlayerEvent[], state: PlayerState = initialPlayerState(DURATIONS)) => events.reduce(playerReducer, state)
const ticks = (seconds: number, dt = 0.05): PlayerEvent[] => Array.from({ length: Math.round(seconds / dt) }, () => ({ type: 'TICK', dt }))

describe('player state machine', () => {
  it('starts on the opening, waiting for Begin', () => {
    const s = initialPlayerState(DURATIONS)
    expect(s).toMatchObject({ status: 'ready', index: 0, elapsed: 0 })
  })

  it('plays the opening sequence but never advances it on its own', () => {
    const s = run(ticks(30))
    expect(s.status).toBe('ready')
    expect(s.index).toBe(0)
    expect(s.elapsed).toBe(10)
    expect(isIdle(s)).toBe(true)
  })

  it('Begin moves to scene 2 and starts playback', () => {
    const s = run([{ type: 'BEGIN' }])
    expect(s).toMatchObject({ status: 'playing', index: 1, elapsed: 0, visit: 1 })
  })

  it('autoplay advances after sequence plus hold, and resets elapsed', () => {
    const before = run([{ type: 'BEGIN' }, ...ticks(11.9)])
    expect(before.index).toBe(1)
    const s = run(ticks(0.15), before)
    expect(s.index).toBe(2)
    expect(s.elapsed).toBeLessThan(0.15) // the new scene starts near zero
  })

  it('ends on the last scene instead of wrapping', () => {
    const s = run([{ type: 'GOTO', index: 2 }, ...ticks(9)])
    expect(s.status).toBe('ended')
    expect(s.index).toBe(2)
    expect(isIdle(s)).toBe(true)
  })

  it('a pause from an overlay keeps the exact position, and resuming continues from it', () => {
    const before = run([{ type: 'BEGIN' }, ...ticks(3)])
    const paused = run([{ type: 'PAUSE', reason: 'overlay' }, ...ticks(20)], before)
    expect(paused.elapsed).toBeCloseTo(before.elapsed)
    expect(paused.index).toBe(before.index)
    const resumed = run([{ type: 'RESUME', reason: 'overlay' }, { type: 'TICK', dt: 0.05 }], paused)
    expect(resumed.elapsed).toBeCloseTo(before.elapsed + 0.05)
  })

  it('needs every pause reason cleared before it moves again', () => {
    const s = run([{ type: 'BEGIN' }, { type: 'PAUSE', reason: 'user' }, { type: 'PAUSE', reason: 'hidden' }, { type: 'RESUME', reason: 'user' }, ...ticks(1)])
    expect(s.elapsed).toBe(0)
    expect(s.pausedBy).toEqual(['hidden'])
  })

  it('does not duplicate pause reasons', () => {
    const s = run([{ type: 'PAUSE', reason: 'user' }, { type: 'PAUSE', reason: 'user' }])
    expect(s.pausedBy).toEqual(['user'])
  })

  it('TOGGLE pauses and resumes for the user only', () => {
    const s1 = run([{ type: 'BEGIN' }, { type: 'TOGGLE' }])
    expect(s1.pausedBy).toEqual(['user'])
    expect(run([{ type: 'TOGGLE' }], s1).pausedBy).toEqual([])
  })

  it('every navigation is a new visit, so a revisited scene restarts from its first frame', () => {
    const a = run([{ type: 'BEGIN' }, ...ticks(4)])
    const b = run([{ type: 'NEXT' }, { type: 'PREV' }], a)
    expect(b.index).toBe(a.index)
    expect(b.elapsed).toBe(0)
    expect(b.visit).toBe(a.visit + 2)
  })

  it('navigation clears overlay and interaction pauses but keeps user and hidden', () => {
    const s = run([{ type: 'BEGIN' }, { type: 'PAUSE', reason: 'overlay' }, { type: 'PAUSE', reason: 'interaction' }, { type: 'PAUSE', reason: 'user' }, { type: 'NEXT' }])
    expect(s.pausedBy).toEqual(['user'])
  })

  it('PREV at the first scene restarts it; NEXT at the last does nothing', () => {
    const first = run([{ type: 'PREV' }])
    expect(first).toMatchObject({ index: 0, status: 'ready', visit: 1 })
    const last = run([{ type: 'GOTO', index: 2 }])
    expect(run([{ type: 'NEXT' }], last)).toBe(last)
  })

  it('GOTO clamps to the story', () => {
    expect(run([{ type: 'GOTO', index: 99 }]).index).toBe(2)
    expect(run([{ type: 'GOTO', index: -4 }]).index).toBe(0)
  })

  it('REPLAY returns to the opening and plays from there, keeping only a hidden-window pause', () => {
    const ended = run([{ type: 'GOTO', index: 2 }, ...ticks(9), { type: 'PAUSE', reason: 'user' }, { type: 'PAUSE', reason: 'hidden' }])
    const s = run([{ type: 'REPLAY' }], ended)
    expect(s).toMatchObject({ status: 'playing', index: 0, elapsed: 0, pausedBy: ['hidden'] })
    // During a replay the opening advances on its own.
    expect(run([{ type: 'RESUME', reason: 'hidden' }, ...ticks(10.1)], s).index).toBe(1)
  })

  it('caps a long frame, so a throttled tab cannot skip a scene', () => {
    const s = run([{ type: 'BEGIN' }, { type: 'TICK', dt: 30 }])
    expect(s.index).toBe(1)
    expect(s.elapsed).toBeCloseTo(MAX_TICK_SECONDS)
  })

  it('ignores ticks that are zero or negative', () => {
    const s = run([{ type: 'BEGIN' }])
    expect(run([{ type: 'TICK', dt: 0 }, { type: 'TICK', dt: -1 }], s)).toBe(s)
  })

  it('LOAD starts a new story (a new year) at the opening', () => {
    const s = run([{ type: 'BEGIN' }, ...ticks(2), { type: 'LOAD', durations: [5, 5] }])
    expect(s).toMatchObject({ status: 'ready', index: 0, elapsed: 0, durations: [5, 5] })
  })

  it('is frame-rate independent: 120 Hz and 60 Hz reach the same position', () => {
    const fast = run([{ type: 'BEGIN' }, ...ticks(3, 1 / 120)])
    const slow = run([{ type: 'BEGIN' }, ...ticks(3, 1 / 60)])
    expect(fast.elapsed).toBeCloseTo(slow.elapsed, 6)
  })
})
