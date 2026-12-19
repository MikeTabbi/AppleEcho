/**
 * The Wrapped player as a pure state machine (docs/WRAPPED_ARCHITECTURE.md, "Player").
 * No timers or DOM here: the clock sends TICK, the controls send the rest. That keeps playback
 * logic unit-testable and replay exact.
 */

export type PauseReason = 'user' | 'interaction' | 'overlay' | 'hidden'

export interface PlayerState {
  /** ready: the opening waits for Begin. playing: the story runs. ended: the last scene finished. */
  status: 'ready' | 'playing' | 'ended'
  index: number
  /** Seconds into the current scene's visit. */
  elapsed: number
  /** Increments on every navigation; scenes are keyed by it, so a revisit restarts from frame one. */
  visit: number
  /** Playback advances only while this is empty. Sorted, without duplicates. */
  pausedBy: readonly PauseReason[]
  /** Per scene: sequence plus hold, in seconds. */
  durations: readonly number[]
}

export type PlayerEvent =
  | { type: 'LOAD'; durations: readonly number[] }
  | { type: 'BEGIN' }
  | { type: 'NEXT' }
  | { type: 'PREV' }
  | { type: 'GOTO'; index: number }
  | { type: 'PAUSE'; reason: PauseReason }
  | { type: 'RESUME'; reason: PauseReason }
  | { type: 'TOGGLE' }
  | { type: 'TICK'; dt: number }
  | { type: 'REPLAY' }

/** A frame longer than this (a throttled tab, a debugger pause) advances the clock by this only. */
export const MAX_TICK_SECONDS = 0.1

export function initialPlayerState(durations: readonly number[] = []): PlayerState {
  return { status: 'ready', index: 0, elapsed: 0, visit: 0, pausedBy: [], durations }
}

function withReason(reasons: readonly PauseReason[], reason: PauseReason): readonly PauseReason[] {
  return reasons.includes(reason) ? reasons : [...reasons, reason].sort()
}

function withoutReason(reasons: readonly PauseReason[], reason: PauseReason) {
  return reasons.includes(reason) ? reasons.filter((r) => r !== reason) : reasons
}

function goTo(state: PlayerState, index: number): PlayerState {
  const last = state.durations.length - 1
  if (last < 0) return state
  const target = Math.min(Math.max(index, 0), last)
  return {
    ...state,
    index: target,
    elapsed: 0,
    visit: state.visit + 1,
    // The scene being left closes its overlays; their pauses must not outlive it.
    pausedBy: state.pausedBy.filter((r) => r !== 'interaction' && r !== 'overlay'),
    // Leaving the opening (or returning from the end) means the story is running.
    status: state.status === 'ready' && target === 0 ? 'ready' : 'playing',
  }
}

export function isRunning(state: PlayerState): boolean {
  return state.status !== 'ended' && state.pausedBy.length === 0 && state.durations.length > 0
}

export function playerReducer(state: PlayerState, event: PlayerEvent): PlayerState {
  switch (event.type) {
    case 'LOAD':
      return { ...initialPlayerState(event.durations), visit: state.visit + 1 }
    case 'BEGIN':
      return state.status === 'ready' ? { ...goTo(state, 1), status: 'playing' } : state
    case 'NEXT':
      if (state.status === 'ready') return { ...goTo(state, 1), status: 'playing' }
      return state.index >= state.durations.length - 1 ? state : goTo(state, state.index + 1)
    case 'PREV':
      return goTo(state, state.index - 1)
    case 'GOTO':
      return goTo(state, event.index)
    case 'PAUSE':
      return { ...state, pausedBy: withReason(state.pausedBy, event.reason) }
    case 'RESUME':
      return { ...state, pausedBy: withoutReason(state.pausedBy, event.reason) }
    case 'TOGGLE':
      return state.pausedBy.includes('user')
        ? { ...state, pausedBy: withoutReason(state.pausedBy, 'user') }
        : { ...state, pausedBy: withReason(state.pausedBy, 'user') }
    case 'REPLAY':
      return {
        ...state,
        status: 'playing',
        index: 0,
        elapsed: 0,
        visit: state.visit + 1,
        // A replay is a fresh start; only the window being hidden still holds it.
        pausedBy: state.pausedBy.filter((r) => r === 'hidden'),
      }
    case 'TICK': {
      if (!isRunning(state) || event.dt <= 0) return state
      const duration = state.durations[state.index] ?? 0
      const elapsed = state.elapsed + Math.min(event.dt, MAX_TICK_SECONDS)
      if (elapsed < duration) return { ...state, elapsed }
      if (state.status === 'ready') return { ...state, elapsed: duration } // waits for Begin
      if (state.index >= state.durations.length - 1) {
        return { ...state, elapsed: duration, status: 'ended' }
      }
      return goTo(state, state.index + 1)
    }
  }
}

/** True when the clock has nothing to do (so it can stop requesting frames). */
export function isIdle(state: PlayerState): boolean {
  if (!isRunning(state)) return true
  return state.status === 'ready' && state.elapsed >= (state.durations[state.index] ?? 0)
}
