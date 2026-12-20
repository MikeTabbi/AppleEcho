import { AnimatePresence, motion, useIsPresent, useMotionValue } from 'motion/react'
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Pause, Play, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { GlassIconButton } from '../../design/materials/GlassButton'
import { GlassSurface } from '../../design/materials/GlassSurface'
import { EchoMark } from '../../design/motif/EchoMark'
import { duration as durations, ease } from '../../design/motion/tokens'
import { useEchoDesign } from '../../design/provider/context'
import { themeList } from '../../design/themes/themes'
import type { ThemeId } from '../../design/themes/types'
import { layers } from '../../design/tokens/layers'
import type { ContactDisplayMode } from '../../privacy/contacts'
import { usePlayerClock, useVisibilityPause } from '../engine/clock'
import { plan } from '../engine/plan'
import { isIdle, type PlayerState } from '../engine/player'
import { createQualityMonitor, QualityContext, TIERS, type Tier } from '../engine/quality'
import { createPlayerStore, type PlayerStore, usePlayerSelector } from '../engine/store'
import type { PlannedScene, WrappedInput } from '../engine/types'
import { perfEnabled, perfMark, perfSet, perfSetScene, startFrameRecorder } from '../perf/frameRecorder'
import { PlayerActionsContext } from '../scenes/kit/actions'
import { geometryFor, type StageGeometry, StageGeometryContext } from '../scenes/kit/geometry'
import { SceneInteractionContext } from '../scenes/kit/interaction'
import { EchoStage } from '../stage/EchoStage'
import { type RendererChoice, rendererFromUrl } from '../stage/webgl'
import { PROTOTYPE_STORY } from '../stories/definitions'
import { Progress } from './Progress'
import { useFullscreen } from './useFullscreen'
import { useSwipeNavigation } from './useGestures'

interface WrappedPlayerProps {
  input: WrappedInput
  onSelectYear: (year: number) => void
  onExit: () => void
  /** How visible people are written (src/privacy/contacts.ts). Default: full names. */
  contactDisplay?: ContactDisplayMode
  /** Single-key shortcuts (arrows, Page keys, Space, Home). Escape and Tab always work. */
  shortcuts?: boolean
}

/** Elements that own the arrow keys and Space: shortcuts never act while one has focus. */
const KEY_OWNERS = 'input, select, textarea, [contenteditable="true"], [role="radiogroup"], [role="slider"], [role="listbox"], [role="menu"], fieldset'

interface Structure {
  status: PlayerState['status']
  index: number
  visit: number
  pausedBy: PlayerState['pausedBy']
  idle: boolean
}

const selectStructure = (s: PlayerState): Structure => ({
  status: s.status,
  index: s.index,
  visit: s.visit,
  pausedBy: s.pausedBy,
  idle: isIdle(s),
})
const sameStructure = (a: Structure, b: Structure) =>
  a.status === b.status && a.index === b.index && a.visit === b.visit && a.pausedBy === b.pausedBy && a.idle === b.idle

declare global {
  interface Window {
    __aeWrapped?: PlayerStore
  }
}

/**
 * One visit of one scene. It follows the player clock while it is the current scene and freezes
 * its own clock when it starts to exit, so the outgoing scene does not jump back to its first
 * frame while the incoming one begins.
 */
function SceneHost({ scene, store, reducedMotion, year }: { scene: PlannedScene; store: PlayerStore; reducedMotion: boolean; year: number }) {
  const present = useIsPresent()
  const local = useMotionValue(store.time.get())
  useEffect(() => {
    if (!present) return
    local.set(store.time.get())
    return store.time.on('change', (value) => local.set(value))
  }, [present, local, store])
  const Scene = scene.definition.scene
  return (
    <motion.section
      className="absolute inset-0"
      aria-roledescription="scene"
      aria-label={scene.definition.title(scene.data as never)}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: durations.gentle, ease: ease.enter } }}
      exit={{ opacity: 0, transition: { duration: durations.base, ease: ease.exit } }}
    >
      <Scene data={scene.data} time={local} duration={scene.duration} reducedMotion={reducedMotion} seed={scene.seed} year={year} />
    </motion.section>
  )
}

/**
 * The full-screen Wrapped presentation (docs/WRAPPED_ARCHITECTURE.md, "Player"). Owns the store,
 * the clock, the persistent echo stage and the glass controls. Scenes only present.
 */
export function WrappedPlayer({ input, onSelectYear, onExit, contactDisplay = 'full', shortcuts = true }: WrappedPlayerProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const { setThemeOverride, accessibility } = useEchoDesign()
  const [themeChoice, setThemeChoice] = useState<ThemeId | 'story'>('story')
  const storyPlan = useMemo(
    () => plan(input, PROTOTYPE_STORY, { themeOverride: themeChoice === 'story' ? null : themeChoice, contactDisplay }),
    [input, themeChoice, contactDisplay],
  )
  const [store] = useState(() => createPlayerStore(storyPlan.scenes.map((s) => s.duration)))
  const structure = usePlayerSelector(store, selectStructure, sameStructure)
  const scene = storyPlan.scenes[structure.index]
  const paused = structure.pausedBy.length > 0
  const reducedMotion = accessibility.reduceMotion

  // A new year (a new input) restarts the story; a theme change does not.
  const scenesRef = useRef(storyPlan.scenes)
  useLayoutEffect(() => {
    scenesRef.current = storyPlan.scenes
  })
  // The store is created with the first plan, so only a later input (another year) reloads it;
  // reloading on mount would remount the opening and cross-fade it into itself.
  const loadedInput = useRef(input)
  useEffect(() => {
    if (loadedInput.current === input) return
    loadedInput.current = input
    store.dispatch({ type: 'LOAD', durations: scenesRef.current.map((s) => s.duration) })
  }, [store, input])

  // Adaptive quality, fed by the clock's real frame intervals.
  const [tier, setTier] = useState<Tier>(0)
  const monitor = useMemo(() => createQualityMonitor(), [])
  const onFrame = useCallback(
    (frameMs: number, now: number) => {
      const next = monitor.sample(frameMs, now)
      if (next !== null) {
        setTier(next)
        perfSet('tier', next)
      }
    },
    [monitor],
  )
  usePlayerClock(store, !structure.idle, onFrame)
  useVisibilityPause(store)

  // Each scene sets its theme for the duration of the story; leaving restores the user's own.
  useEffect(() => {
    if (scene) setThemeOverride(scene.theme)
  }, [scene, setThemeOverride])
  useEffect(() => () => setThemeOverride(null), [setThemeOverride])

  // Ambient CSS loops hold still while the story is paused (no idle animation work).
  useEffect(() => {
    document.documentElement.dataset.playerPaused = String(paused || structure.idle)
    return () => {
      delete document.documentElement.dataset.playerPaused
    }
  }, [paused, structure.idle])

  // Measurement hooks (development only, `?perf=1`).
  const perf = useMemo(() => perfEnabled(), [])
  useEffect(() => {
    if (!perf) return
    window.__aeWrapped = store
    const stop = startFrameRecorder()
    perfMark('player-mounted')
    return () => {
      stop()
      delete window.__aeWrapped
    }
  }, [perf, store])
  useEffect(() => perfSetScene(structure.index), [structure.index])

  // Geometry for scenes that align with the stage (clock, orbits, emblem).
  const [geometry, setGeometry] = useState<StageGeometry>(() => geometryFor(window.innerWidth, window.innerHeight))
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const observer = new ResizeObserver(() => {
      setGeometry((g) => (g.width === el.clientWidth && g.height === el.clientHeight ? g : geometryFor(el.clientWidth, el.clientHeight)))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const fullscreen = useFullscreen(rootRef)
  const next = useCallback(() => store.dispatch({ type: 'NEXT' }), [store])
  const prev = useCallback(() => store.dispatch({ type: 'PREV' }), [store])
  const exit = useCallback(() => {
    void fullscreen.exit()
    onExit()
  }, [fullscreen, onExit])
  useSwipeNavigation(rootRef, next, prev)

  // Keyboard: arrows and Page keys move, Space pauses, Home restarts (all switchable off in
  // Data & privacy); Escape leaves. A key never acts while a control that uses it has focus.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      // An open dialog owns the keyboard (Escape closes it; arrows must not change the scene behind it).
      if (target?.closest('[role="dialog"]')) return
      if (event.key === 'Escape') {
        if (document.fullscreenElement) return // the browser leaves full screen first
        exit()
        return
      }
      if (!shortcuts || target?.closest(KEY_OWNERS)) return
      const interactive = target?.closest('button, a, summary')
      switch (event.key) {
        case 'ArrowRight':
        case 'PageDown':
          event.preventDefault()
          next()
          break
        case 'ArrowLeft':
        case 'PageUp':
          event.preventDefault()
          prev()
          break
        case ' ':
          if (interactive) return // Space activates the focused control
          event.preventDefault()
          store.dispatch({ type: 'TOGGLE' })
          break
        case 'Home':
          event.preventDefault()
          store.dispatch({ type: 'GOTO', index: 0 })
          break
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [store, next, prev, exit, shortcuts])

  // Keep keyboard focus inside the player when the focused control left with its scene.
  useEffect(() => {
    if (document.activeElement === document.body || document.activeElement === null) rootRef.current?.focus({ preventScroll: true })
  }, [structure.visit])

  const interaction = useMemo(
    () => ({
      pause: (reason: 'interaction' | 'overlay') => store.dispatch({ type: 'PAUSE', reason }),
      resume: (reason: 'interaction' | 'overlay') => store.dispatch({ type: 'RESUME', reason }),
    }),
    [store],
  )
  const [portal, setPortal] = useState<HTMLDivElement | null>(null)
  const actions = useMemo(
    () => ({
      begin: () => store.dispatch({ type: 'BEGIN' }),
      replay: () => store.dispatch({ type: 'REPLAY' }),
      overview: exit,
      selectYear: onSelectYear,
      openExportPreview: () => {},
      portal,
      years: input.provenance.years_available,
      skipped: storyPlan.skipped,
    }),
    [store, exit, onSelectYear, portal, input.provenance.years_available, storyPlan.skipped],
  )

  const [renderer, setRenderer] = useState<RendererChoice | null>(null)
  const preferred = useMemo(() => rendererFromUrl(), [])
  const onRenderer = useCallback((r: RendererChoice) => {
    setRenderer(r)
    perfSet('renderer', r)
  }, [])
  const onFirstFrame = useCallback(() => perfMark('stage-first-frame'), [])

  const ready = structure.status === 'ready'
  const describe = scene ? scene.definition.describe(scene.data as never) : ''

  return (
    <div
      ref={(el) => {
        rootRef.current = el
        setPortal(el)
      }}
      className="wrapped-player"
      tabIndex={-1}
      role="region"
      aria-label={`AppleEcho Wrapped ${input.year}`}
      data-paused={paused}
      data-status={structure.status}
      data-scene={scene?.definition.id}
      data-renderer={renderer ?? undefined}
    >
      <QualityContext value={tier}>
        <StageGeometryContext value={geometry}>
          <PlayerActionsContext value={actions}>
            <SceneInteractionContext value={interaction}>
              <EchoStage
                pose={scene?.definition.stage ?? 'echo'}
                playing={!paused}
                maxDpr={TIERS[tier].maxDpr}
                preferred={preferred}
                onRenderer={onRenderer}
                onFirstFrame={onFirstFrame}
              />

              <div className="absolute inset-0" style={{ zIndex: layers.content }}>
                <AnimatePresence initial={false}>
                  {scene ? (
                    <SceneHost
                      key={`${structure.index}:${structure.visit}`}
                      scene={scene}
                      store={store}
                      reducedMotion={reducedMotion}
                      year={input.year}
                    />
                  ) : null}
                </AnimatePresence>
              </div>

              <p className="sr-only" aria-live="polite" aria-atomic="true">
                {scene ? `Scene ${structure.index + 1} of ${storyPlan.scenes.length}. ${describe}` : ''}
              </p>

              <header className="player-top" style={{ zIndex: layers.chrome }}>
                <div className="flex items-center gap-2.5">
                  <EchoMark size={26} />
                  <span className="type-display tabular text-base">{input.year}</span>
                  {/* The data mode is always on screen, at every width. */}
                  <span className="glass rounded-full px-2.5 py-0.5 text-[0.7rem] font-semibold" data-tier="thin" data-mode={input.provenance.mode}>
                    {input.provenance.is_synthetic ? 'Synthetic' : 'From this Mac'}
                  </span>
                </div>
                <div className={`min-w-0 flex-1 transition-opacity ${ready ? 'pointer-events-none opacity-0' : 'opacity-100'}`} aria-hidden={ready}>
                  <Progress scenes={storyPlan.scenes} index={structure.index} time={store.time} onSelect={(index) => store.dispatch({ type: 'GOTO', index })} />
                </div>
                <div className="flex items-center gap-2">
                  {fullscreen.supported ? (
                    <GlassIconButton
                      label={fullscreen.active ? 'Exit full screen' : 'Full screen'}
                      icon={fullscreen.active ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                      onClick={() => void fullscreen.toggle()}
                    />
                  ) : null}
                  <GlassIconButton label="Exit Wrapped" icon={<X size={18} />} onClick={exit} />
                </div>
              </header>

              {!ready ? (
                <div className="player-bottom" style={{ zIndex: layers.chrome }}>
                  <GlassSurface tier="thin" className="flex items-center gap-1.5 rounded-full p-1.5">
                    <GlassIconButton label="Previous scene" icon={<ChevronLeft size={20} />} onClick={prev} disabled={structure.index === 0} />
                    <GlassIconButton
                      label={structure.pausedBy.includes('user') ? 'Resume' : 'Pause'}
                      icon={structure.pausedBy.includes('user') ? <Play size={18} /> : <Pause size={18} />}
                      onClick={() => store.dispatch({ type: 'TOGGLE' })}
                      disabled={structure.status === 'ended'}
                      aria-pressed={structure.pausedBy.includes('user')}
                    />
                    <GlassIconButton label="Next scene" icon={<ChevronRight size={20} />} onClick={next} disabled={structure.index >= storyPlan.scenes.length - 1} />
                    <span aria-hidden className="mx-1 h-6 w-px bg-ink/15" />
                    <GlassIconButton label="Replay from the start" icon={<RotateCcw size={17} />} onClick={actions.replay} />
                    <label className="theme-select">
                      <span className="sr-only">Theme</span>
                      <select value={themeChoice} onChange={(e) => setThemeChoice(e.target.value as ThemeId | 'story')}>
                        <option value="story">Scene themes</option>
                        {themeList.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </GlassSurface>
                  {paused && structure.status !== 'ended' && !structure.pausedBy.every((r) => r === 'hidden') ? (
                    <p className="glass mt-2 rounded-full px-3 py-1 text-center text-xs" data-tier="thin" role="status">
                      {structure.pausedBy.includes('user') ? 'Paused' : 'Paused while you explore'}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </SceneInteractionContext>
          </PlayerActionsContext>
        </StageGeometryContext>
      </QualityContext>
    </div>
  )
}
