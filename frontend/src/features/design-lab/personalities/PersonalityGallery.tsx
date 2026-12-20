import { useMotionValue } from 'motion/react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { GlassButton } from '../../../design/materials/GlassButton'
import { GlassSurface } from '../../../design/materials/GlassSurface'
import { SegmentedControl } from '../../../design/materials/SegmentedControl'
import { useEchoDesign } from '../../../design/provider/context'
import { themeList, themes } from '../../../design/themes/themes'
import type { ThemeId } from '../../../design/themes/types'
import { sceneSeed } from '../../../wrapped/engine/seed'
import type { ArchetypeCandidate, ArchetypeId, WrappedInput } from '../../../wrapped/engine/types'
import { PlayerActionsContext } from '../../../wrapped/scenes/kit/actions'
import { geometryFor, StageGeometryContext } from '../../../wrapped/scenes/kit/geometry'
import { formatArchetypeValue } from '../../../wrapped/scenes/personality/copy'
import { Personality } from '../../../wrapped/scenes/personality/Personality'
import { EchoStage } from '../../../wrapped/stage/EchoStage'
import { ARCHETYPE_THEMES, communicationPersonality, personalityData } from '../../../wrapped/stories/definitions'
import { Section } from '../Section'
import personaFixtures from './personas.synthetic.json'

/**
 * The personality gallery (Phase 2.5, Step 9). Each persona is a small synthetic dataset built so
 * that one rule wins, run through the real metric pipeline by
 * `python -m appleecho.synthetic.export_fixtures`. Nothing here is hand-written: the values in
 * the table are what the backend computed, and a persona whose rule needs text analytics carries
 * synthetic message text with text analytics enabled for that fixture only.
 */

interface PersonaFixture {
  persona: ArchetypeId
  text_analytics: boolean
  wrapped: WrappedInput
}

const PERSONAS = personaFixtures as unknown as PersonaFixture[]
const SEQUENCE = communicationPersonality.duration.sequence + communicationPersonality.duration.hold

const FRAMES = {
  desktop: { width: 880, height: 550, label: 'Desktop' },
  phone: { width: 360, height: 740, label: 'Phone' },
} as const
type Frame = keyof typeof FRAMES

const STATUS: Record<ArchetypeCandidate['status'], string> = {
  eligible: 'Met',
  below_threshold: 'Not met',
  needs_text_consent: 'Needs text analytics',
  missing_metric: 'Not available',
}

/** A scene clock for the preview: real elapsed time while playing, stopping at the end. */
function usePreviewClock(playing: boolean, replay: number) {
  const time = useMotionValue(0)
  useEffect(() => {
    time.set(0)
  }, [replay, time])
  useEffect(() => {
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const next = Math.min(SEQUENCE, time.get() + (now - last) / 1000)
      last = now
      time.set(next)
      if (next < SEQUENCE) frame = requestAnimationFrame(tick) // no frames once it has finished
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, replay, time])
  return time
}

export function PersonalityGallery() {
  const { setThemeOverride, accessibility, setPreference } = useEchoDesign()
  const [selected, setSelected] = useState<ArchetypeId>(PERSONAS[0]?.persona ?? 'night_owl')
  const [theme, setTheme] = useState<ThemeId | 'page'>('page')
  const [frame, setFrame] = useState<Frame>('desktop')
  const [reduced, setReduced] = useState(false)
  const [playing, setPlaying] = useState(true)
  const [replay, setReplay] = useState(0)
  const [portal, setPortal] = useState<HTMLDivElement | null>(null)
  const time = usePreviewClock(playing, replay)

  const fixture = PERSONAS.find((p) => p.persona === selected) ?? PERSONAS[0]
  const data = useMemo(() => (fixture ? personalityData(fixture.wrapped) : null), [fixture])
  const size = FRAMES[frame]
  const geometry = useMemo(() => geometryFor(size.width, size.height), [size])

  useEffect(() => {
    setThemeOverride(theme === 'page' ? null : theme)
  }, [theme, setThemeOverride])
  useEffect(() => () => setThemeOverride(null), [setThemeOverride])

  const restart = useCallback(() => {
    setReplay((n) => n + 1)
    setPlaying(true)
  }, [])
  const actions = useMemo(
    () => ({ begin: () => {}, replay: restart, overview: () => {}, selectYear: () => {}, openExportPreview: () => {}, portal, years: [], skipped: [] }),
    [portal, restart],
  )

  if (!fixture || !data) return null
  const winner = fixture.wrapped.metrics.archetype.winner

  return (
    <Section
      id="personalities"
      eyebrow="Personality gallery"
      title="Every communication personality"
      intro="Each environment, played from a dedicated synthetic persona computed by the real metric pipeline. The main synthetic dataset is untouched; every person and number here is fictional."
    >
      <div className="flex flex-col gap-6">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Personality">
            {PERSONAS.map((p) => (
              <button
                key={p.persona}
                type="button"
                role="radio"
                aria-checked={p.persona === selected}
                className="glass chip"
                data-tier="thin"
                data-active={p.persona === selected}
                onClick={() => {
                  setSelected(p.persona)
                  restart()
                }}
              >
                {p.wrapped.metrics.archetype.candidates.find((c) => c.id === p.persona)?.name ?? p.persona}
              </button>
            ))}
          </div>

          <div className="mt-5 overflow-x-auto pb-2">
            <div
              ref={setPortal}
              className="gallery-frame relative mx-auto overflow-hidden"
              data-frame={frame}
              data-persona={selected}
              aria-label={`${data.winner.name} environment preview, ${size.label.toLowerCase()} layout`}
              role="group"
              style={{ width: size.width, height: size.height, transform: 'translateZ(0)' }}
            >
              <StageGeometryContext value={geometry}>
                <PlayerActionsContext value={actions}>
                  <EchoStage pose="emblem" playing={playing} maxDpr={2} preferred="svg" />
                  <div className="absolute inset-0">
                    <Personality
                      key={`${selected}:${replay}:${frame}`}
                      data={data}
                      time={time}
                      duration={SEQUENCE}
                      reducedMotion={reduced || accessibility.reduceMotion}
                      seed={sceneSeed(fixture.wrapped.year, 'communication-personality')}
                      year={fixture.wrapped.year}
                    />
                  </div>
                </PlayerActionsContext>
              </StageGeometryContext>
              <span className="gallery-synthetic glass" data-tier="thin">
                Synthetic persona
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <GlassButton icon={<RotateCcw size={16} />} onClick={restart}>
              Replay
            </GlassButton>
            <GlassButton icon={playing ? <Pause size={16} /> : <Play size={16} />} onClick={() => setPlaying((p) => !p)} aria-pressed={!playing}>
              {playing ? 'Pause' : 'Play'}
            </GlassButton>
            <SegmentedControl<Frame>
              label="Layout"
              value={frame}
              options={[
                { value: 'desktop', label: 'Desktop' },
                { value: 'phone', label: 'Phone' },
              ]}
              onChange={(f) => {
                setFrame(f)
                restart()
              }}
            />
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-[18rem_1fr]">
          <GlassSurface className="flex flex-col gap-3 p-5 text-sm">
            <label className="flex flex-col gap-1.5">
              <span className="font-semibold">Theme</span>
              <span className="theme-select">
                <select value={theme} onChange={(e) => setTheme(e.target.value as ThemeId | 'page')}>
                  <option value="page">Page theme</option>
                  {themeList.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </span>
            </label>
            <button type="button" className="glass chip self-start" data-tier="thin" onClick={() => setTheme(ARCHETYPE_THEMES[selected])}>
              Use its scene theme ({themes[ARCHETYPE_THEMES[selected]].name})
            </button>
            <fieldset className="mt-1 flex flex-col gap-2">
              <legend className="font-semibold">Accessibility</legend>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={reduced} onChange={(e) => setReduced(e.target.checked)} /> Reduced motion (this preview)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={accessibility.reduceTransparency}
                  onChange={(e) => setPreference('reduceTransparency', e.target.checked ? 'on' : 'off')}
                />
                Reduced transparency (whole app)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={accessibility.increaseContrast}
                  onChange={(e) => setPreference('increaseContrast', e.target.checked ? 'on' : 'off')}
                />
                Increased contrast (whole app)
              </label>
            </fieldset>
          </GlassSurface>

          <GlassSurface className="p-5 text-sm">
            <p className="font-semibold">Why it won</p>
            <p className="mt-1 text-ink-muted">
              Strength is value ÷ threshold (inverted for ceilings). The strongest rule that was met wins.
              {fixture.text_analytics ? ' This persona has synthetic text analytics enabled.' : ''}
            </p>
            <table className="mt-3 w-full text-left text-xs">
              <caption className="sr-only">Every rule for this persona</caption>
              <thead>
                <tr className="text-ink-muted">
                  <th scope="col" className="py-1 font-semibold">Rule</th>
                  <th scope="col" className="py-1 font-semibold">Value</th>
                  <th scope="col" className="py-1 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {fixture.wrapped.metrics.archetype.candidates.map((c) => (
                  <tr key={c.id} data-winner={c.id === winner} className={c.id === winner ? 'font-semibold' : ''}>
                    <th scope="row" className="py-1 pr-2 font-normal">
                      {c.name}
                    </th>
                    <td className="tabular py-1 pr-2">
                      {c.value === null ? '—' : formatArchetypeValue(c, c.value)}
                      <span className="text-ink-muted">
                        {' '}
                        / {c.ceiling ? '≤' : '≥'} {formatArchetypeValue(c, c.threshold)}
                      </span>
                    </td>
                    <td className="py-1">
                      {c.id === winner ? 'Chosen' : STATUS[c.status]}
                      {c.strength !== null ? <span className="tabular text-ink-muted"> · {c.strength.toFixed(2)}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </GlassSurface>
        </div>
      </div>
    </Section>
  )
}
