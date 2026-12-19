/**
 * Development measurement only (docs/PERFORMANCE.md, "How Phase 2 measures"). Enabled by `?perf=1`.
 * Records every requestAnimationFrame interval, tagged with the scene on screen, plus long tasks,
 * into `window.__aePerf` for the measurement script to read. Off by default: it keeps a frame loop
 * running, so it must never be on during idle checks.
 */

export interface PerfFrame {
  t: number
  dt: number
  scene: number
}

export interface PerfLog {
  frames: PerfFrame[]
  longTasks: { start: number; duration: number }[]
  marks: Record<string, number>
  renderer: string | null
  tier: number
}

declare global {
  interface Window {
    __aePerf?: PerfLog
  }
}

export function perfEnabled(search = typeof window === 'undefined' ? '' : window.location.search) {
  return new URLSearchParams(search).get('perf') === '1'
}

let currentScene = -1

export function perfSetScene(index: number) {
  currentScene = index
}

export function perfMark(name: string) {
  if (window.__aePerf && !(name in window.__aePerf.marks)) window.__aePerf.marks[name] = performance.now()
}

export function perfSet<K extends 'renderer' | 'tier'>(key: K, value: PerfLog[K]) {
  if (window.__aePerf) window.__aePerf[key] = value
}

export function startFrameRecorder(): () => void {
  const log: PerfLog = { frames: [], longTasks: [], marks: {}, renderer: null, tier: 0 }
  window.__aePerf = log
  let last: number | null = null
  let frame = requestAnimationFrame(function step(now) {
    if (last !== null) log.frames.push({ t: now, dt: now - last, scene: currentScene })
    last = now
    frame = requestAnimationFrame(step)
  })
  let observer: PerformanceObserver | null = null
  try {
    observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) log.longTasks.push({ start: entry.startTime, duration: entry.duration })
    })
    observer.observe({ type: 'longtask', buffered: true })
  } catch {
    // Long-task timing is not available in every engine (WebKit lacks it).
  }
  return () => {
    cancelAnimationFrame(frame)
    observer?.disconnect()
  }
}
