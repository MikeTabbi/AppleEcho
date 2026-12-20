import { ArrowLeft, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'

import { CATEGORY_NAMES, STATUS_TEXT } from '../../data/coverage'
import { DataModeBadge } from '../../data/DataModeBadge'
import { useDataStatus } from '../../data/status'
import { GlassButton } from '../../design/materials/GlassButton'
import { GlassSurface } from '../../design/materials/GlassSurface'
import { SegmentedControl } from '../../design/materials/SegmentedControl'
import { EchoMark } from '../../design/motif/EchoMark'
import {
  clearGeneratedData,
  type DataMode,
  fetchSourceExplanations,
  isConsentCurrent,
  revokeAllConsent,
  type SimulatedCondition,
  setConsent,
  setDataMode,
  setOnboardingCompleted,
  setSimulatedCondition,
  setSyntheticPreview,
  type SourceExplanation,
} from '../../lib/api'
import { hasSession } from '../../lib/session'
import { usePreferences } from '../../preferences/preferences'
import type { DataCategory } from '../../wrapped/engine/types'
import { Section } from '../design-lab/Section'
import { ContactPrivacySection } from './ContactPrivacySection'
import { reasonText } from './reasons'
import { SourceConsentCard } from './SourceConsentCard'

const CONDITIONS: readonly { value: SimulatedCondition; label: string }[] = [
  { value: 'not_determined', label: 'Not asked yet' },
  { value: 'granted', label: 'Granted' },
  { value: 'denied', label: 'Denied' },
  { value: 'source_missing', label: 'Database missing' },
  { value: 'source_error', label: 'Database unreadable' },
]

/**
 * Data & privacy (#/settings): the data mode, per-source consent, simulated macOS permissions,
 * contact privacy, shortcuts and deletion. Phase 2.5 never requests a real macOS permission and
 * never reads Apple data; every simulated control says so.
 */
export function Settings() {
  const { state, apply } = useDataStatus()
  const { shortcuts, setPreference } = usePreferences()
  const [explanations, setExplanations] = useState<SourceExplanation[] | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetchSourceExplanations(controller.signal).then(setExplanations, () => {})
    return () => controller.abort()
  }, [])

  const act = async (change: Parameters<typeof apply>[0], done?: string) => {
    try {
      await apply(change)
      if (done) setMessage(done)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error))
    }
  }

  const status = state.status === 'ready' ? state.data : null

  return (
    <div className="relative z-10 min-h-dvh">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="sticky top-4 z-30 mx-auto max-w-6xl px-4">
        <GlassSurface tier="thin" className="flex items-center justify-between gap-4 rounded-full py-2 pr-2 pl-3">
          <a href="#/" className="flex items-center gap-2 rounded-full px-2 py-1 text-sm font-semibold">
            <ArrowLeft size={16} aria-hidden /> <EchoMark size={24} /> <span className="hidden sm:inline">AppleEcho</span>
          </a>
          <DataModeBadge compact />
        </GlassSurface>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-6 pb-20">
        <h1 className="type-display text-display pt-14">Data &amp; privacy</h1>
        <p className="mt-4 max-w-2xl leading-relaxed">
          You decide which sources AppleEcho may use. Everything is processed on this Mac. In this build, macOS permissions are
          simulated and no Apple data is read.
        </p>
        <p className="sr-only" role="status" aria-live="polite">
          {message ?? ''}
        </p>
        {message ? (
          <p className="glass mt-4 inline-block rounded-full px-3 py-1 text-sm" data-tier="thin">
            {message}
          </p>
        ) : null}
        {!hasSession() ? (
          <p className="glass mt-6 rounded-2xl px-4 py-3 text-sm" data-tier="thin">
            This page has no API session. Open AppleEcho from the address the dev server prints (http://127.0.0.1:5173), then reload.
          </p>
        ) : null}
        {state.status === 'error' ? (
          <p className="glass mt-6 rounded-2xl px-4 py-3 text-sm" data-tier="thin">
            {state.message}
          </p>
        ) : null}

        {status ? (
          <>
            <Section
              id="mode"
              eyebrow="Data mode"
              title="Synthetic or yours"
              intro="Synthetic mode uses a generated, fictional dataset and is the default. Real mode would use the sources you enable below. AppleEcho never fills gaps in real data with synthetic records."
            >
              <GlassSurface className="flex flex-col gap-4 p-6">
                <div className="self-start">
                <SegmentedControl<DataMode>
                  label="Data mode"
                  value={status.mode}
                  options={[
                    { value: 'synthetic', label: 'Synthetic' },
                    { value: 'real', label: 'Real (Phase 3)' },
                  ]}
                  onChange={(mode) => void act(() => setDataMode(mode), mode === 'synthetic' ? 'Back in synthetic mode.' : 'Real mode selected.')}
                />
                </div>
                {status.mode === 'real' ? (
                  <div className="text-sm" data-testid="real-mode-notice">
                    <p className="font-semibold">Real mode has no data in this build.</p>
                    <p className="mt-1 text-ink-muted">
                      {status.real_data_extraction_enabled
                        ? 'Real data is enabled.'
                        : 'Reading Apple data is switched off until Phase 3 is authorized, so the recap shows nothing rather than substitute numbers.'}
                    </p>
                    <GlassButton className="mt-3" icon={<RotateCcw size={16} />} onClick={() => void act(() => setDataMode('synthetic'), 'Back in synthetic mode.')}>
                      Return to synthetic mode
                    </GlassButton>
                  </div>
                ) : null}
                <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-5" aria-label="Source status in the current mode">
                  {status.sources.map((s) => (
                    <li key={s.category} className="glass rounded-2xl px-3 py-2" data-tier="thin" data-status={s.status}>
                      <span className="block font-semibold">{CATEGORY_NAMES[s.category]}</span>
                      <span className="block">{STATUS_TEXT[s.status]}</span>
                      <span className="block text-xs text-ink-muted">{reasonText(s.reason)}</span>
                    </li>
                  ))}
                </ul>
              </GlassSurface>
            </Section>

            <Section
              id="sources"
              eyebrow="Consent"
              title="Sources AppleEcho may use"
              intro="Consent is per source and applies to real mode. Nothing is enabled until you read what it involves and confirm. Message-content analytics stays off unless you turn it on."
            >
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {(explanations ?? []).map((explanation) => (
                  <SourceConsentCard
                    key={explanation.category}
                    explanation={explanation}
                    consent={status.consent[explanation.category]}
                    currentVersion={status.explanation_version}
                    blockedBy={
                      explanation.category === 'message_content' && !isConsentCurrent(status.consent.messages, status.explanation_version)
                        ? 'Enable Messages first: message-content analytics builds on it.'
                        : null
                    }
                    onEnable={() => act(() => setConsent(explanation.category, true, status.explanation_version), `${CATEGORY_NAMES[explanation.category]} enabled.`)}
                    onDisable={() => act(() => setConsent(explanation.category, false), `${CATEGORY_NAMES[explanation.category]} turned off.`)}
                  />
                ))}
              </div>
            </Section>

            {status.simulated_conditions ? (
              <Section
                id="simulation"
                eyebrow="Simulation"
                title="Simulated macOS conditions"
                intro="For development: choose what macOS would report for each source in real mode. No permission is requested and nothing on this Mac is checked."
              >
                <GlassSurface className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-5">
                  {(Object.keys(CATEGORY_NAMES) as DataCategory[]).map((category) => (
                    <label key={category} className="flex flex-col gap-1.5 text-sm">
                      <span className="font-semibold">{CATEGORY_NAMES[category]}</span>
                      <span className="theme-select">
                        <select
                          value={status.simulated_conditions?.[category]}
                          onChange={(e) => void act(() => setSimulatedCondition(category, e.target.value as SimulatedCondition))}
                        >
                          {CONDITIONS.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </span>
                    </label>
                  ))}
                </GlassSurface>
                <SyntheticPreviewPanel
                  disabled={status.synthetic_preview.disabled}
                  textAnalytics={status.synthetic_preview.text_analytics}
                  onChange={(disabled, text) => void act(() => setSyntheticPreview(disabled, text))}
                />
              </Section>
            ) : null}

            <Section id="contacts" eyebrow="People" title="Contact privacy">
              <ContactPrivacySection />
            </Section>

            <Section id="keyboard" eyebrow="Keyboard" title="Shortcuts">
              <GlassSurface className="flex flex-col gap-4 p-6 md:max-w-xl">
                <SegmentedControl
                  label="Single-key shortcuts in Wrapped"
                  value={shortcuts ? 'on' : 'off'}
                  options={[
                    { value: 'on', label: 'On' },
                    { value: 'off', label: 'Off' },
                  ]}
                  onChange={(v) => setPreference('shortcuts', v === 'on')}
                />
                <p className="text-sm text-ink-muted">
                  Arrow and Page keys change scene, Space pauses, Home restarts. Turn them off if they clash with a screen reader or
                  other assistive software. Tab, Enter, Escape and every on-screen control keep working.
                </p>
              </GlassSurface>
            </Section>

            <Section id="delete" eyebrow="Your data" title="Delete and withdraw">
              <div className="flex flex-wrap gap-3">
                <GlassButton
                  icon={<Trash2 size={16} />}
                  onClick={() =>
                    void act(async () => {
                      const result = await clearGeneratedData()
                      return result.status
                    }, 'Generated results cleared.')
                  }
                >
                  Clear generated data
                </GlassButton>
                <GlassButton onClick={() => void act(revokeAllConsent, 'Consent withdrawn for every source. Back in synthetic mode.')}>
                  Withdraw all consent
                </GlassButton>
                <GlassButton onClick={() => void act(() => setOnboardingCompleted(false), 'Onboarding will show again.')}>
                  Show onboarding again
                </GlassButton>
              </div>
              <p className="mt-4 max-w-2xl text-sm text-ink-muted">
                Clearing deletes results AppleEcho calculated. It never changes Apple’s databases or the synthetic dataset.
                Withdrawing consent does not revoke macOS permissions; manage those in System Settings → Privacy &amp; Security.
              </p>
            </Section>
          </>
        ) : null}
      </main>
    </div>
  )
}

function SyntheticPreviewPanel({
  disabled,
  textAnalytics,
  onChange,
}: {
  disabled: DataCategory[]
  textAnalytics: boolean
  onChange: (disabled: DataCategory[], textAnalytics: boolean) => void
}) {
  const toggles: DataCategory[] = ['messages', 'facetime', 'phone', 'contacts']
  return (
    <GlassSurface className="mt-5 p-6">
      <h3 className="font-semibold">Preview missing sources on synthetic data</h3>
      <p className="mt-1 text-sm text-ink-muted">
        Turn synthetic sources off to see how Wrapped behaves when one is unavailable. The badge shows “simulation” while any is on.
      </p>
      <fieldset className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <legend className="sr-only">Synthetic sources</legend>
        {toggles.map((c) => (
          <label key={c} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={!disabled.includes(c)}
              onChange={(e) => onChange(e.target.checked ? disabled.filter((d) => d !== c) : [...disabled, c], textAnalytics)}
            />
            {CATEGORY_NAMES[c]}
          </label>
        ))}
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={textAnalytics} onChange={(e) => onChange(disabled, e.target.checked)} />
          Synthetic message-content analytics
        </label>
      </fieldset>
    </GlassSurface>
  )
}
