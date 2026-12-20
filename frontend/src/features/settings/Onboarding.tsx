import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { navigate } from '../../app/route'
import { CATEGORY_NAMES } from '../../data/coverage'
import { DataModeBadge } from '../../data/DataModeBadge'
import { useDataStatus } from '../../data/status'
import { GlassButton } from '../../design/materials/GlassButton'
import { GlassSurface } from '../../design/materials/GlassSurface'
import { EchoMark } from '../../design/motif/EchoMark'
import {
  fetchSourceExplanations,
  isConsentCurrent,
  type SimulatedCondition,
  setConsent,
  setOnboardingCompleted,
  setSimulatedCondition,
  type SourceExplanation,
} from '../../lib/api'
import type { DataCategory } from '../../wrapped/engine/types'
import { SourceExplanationView } from './SourceExplanationView'

const STEPS = ['Welcome', 'Two kinds of permission', 'Choose sources', 'macOS (simulated)', 'Done'] as const

/**
 * The simulated onboarding (#/onboarding). It records real application-level consent through the
 * API, but the macOS step is a simulation: nothing is requested, and no Apple data is read. The app
 * stays in synthetic mode at the end, because real data arrives in Phase 3.
 */
export function Onboarding() {
  const { state, apply } = useDataStatus()
  const [step, setStep] = useState(0)
  const [explanations, setExplanations] = useState<SourceExplanation[]>([])
  const [chosen, setChosen] = useState<Set<DataCategory>>(new Set())
  const [expanded, setExpanded] = useState<DataCategory | null>(null)
  const [simulated, setSimulated] = useState<SimulatedCondition | null>(null)
  const [error, setError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetchSourceExplanations(controller.signal).then(setExplanations, (e: unknown) => {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e))
    })
    return () => controller.abort()
  }, [])

  // Each step moves focus to its heading, so keyboard and screen-reader users start at the top.
  useEffect(() => {
    heading.current?.focus()
  }, [step])

  const status = state.status === 'ready' ? state.data : null
  const toggle = (category: DataCategory) =>
    setChosen((current) => {
      const next = new Set(current)
      if (next.has(category)) {
        next.delete(category)
        if (category === 'messages') next.delete('message_content')
      } else next.add(category)
      return next
    })

  const saveConsent = async () => {
    if (!status) return
    setError(null)
    try {
      // Messages first: message-content consent requires it.
      const order: DataCategory[] = ['messages', 'facetime', 'phone', 'contacts', 'message_content']
      for (const category of order) {
        const want = chosen.has(category)
        if (isConsentCurrent(status.consent[category], status.explanation_version) !== want) {
          await apply(() => setConsent(category, want, status.explanation_version))
        }
      }
      setStep(3)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const simulate = async (condition: SimulatedCondition) => {
    setError(null)
    try {
      for (const category of chosen) await apply(() => setSimulatedCondition(category, condition))
      setSimulated(condition)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const finish = async () => {
    await apply(() => setOnboardingCompleted(true)).catch(() => {})
    navigate({ name: 'overview' })
  }

  return (
    <div className="relative z-10 flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between px-6 pt-6">
        <a href="#/" className="flex items-center gap-2 text-sm font-semibold">
          <EchoMark size={26} /> AppleEcho
        </a>
        <DataModeBadge compact />
      </header>
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-12">
        <ol className="mb-6 flex flex-wrap gap-2 text-xs" aria-label="Onboarding steps">
          {STEPS.map((label, i) => (
            <li
              key={label}
              className="glass rounded-full px-2.5 py-1"
              data-tier="thin"
              aria-current={i === step ? 'step' : undefined}
              data-active={i === step}
            >
              {i + 1}. {label}
            </li>
          ))}
        </ol>
        <GlassSurface className="p-7 sm:p-9">
          <h1 ref={heading} tabIndex={-1} className="type-display text-title outline-none">
            {
              [
                'Your conversations stay on this Mac',
                'AppleEcho asks twice, on purpose',
                'Choose what AppleEcho may use',
                'macOS permission (simulated)',
                'You are set up',
              ][step]
            }
          </h1>

          {step === 0 ? (
            <div className="mt-4 space-y-3 leading-relaxed">
              <p>AppleEcho turns your message and call history into a recap. It runs entirely on this Mac: nothing is uploaded, synced or shared.</p>
              <p>It reads metadata (who, when, how long) and never message text unless you turn on message-content analytics.</p>
              <p className="glass rounded-2xl px-3 py-2 text-sm" data-tier="thin">
                This is a simulation. No macOS permission will be requested and no Apple data will be read. AppleEcho stays on synthetic data.
              </p>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="mt-4 space-y-3 leading-relaxed">
              <p>
                <span className="font-semibold">Your consent in AppleEcho.</span> You enable each source here, one by one. AppleEcho uses only
                what you enable, and you can turn any source off at any time.
              </p>
              <p>
                <span className="font-semibold">macOS permission.</span> Reading Messages and call history is expected to need Full Disk Access,
                which you grant in System Settings. It is broad: it would technically allow reading other protected files. It does not give
                AppleEcho permission to use them; AppleEcho reads only the sources you enable.
              </p>
              <p className="text-sm text-ink-muted">
                Granting one does not grant the other. Turning a source off in AppleEcho does not revoke the macOS permission.
              </p>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="mt-4">
              <ul className="space-y-3">
                {explanations.map((e) => {
                  const blocked = e.category === 'message_content' && !chosen.has('messages')
                  return (
                    <li key={e.category} className="glass rounded-2xl p-4" data-tier="thin">
                      <label className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={chosen.has(e.category)}
                          disabled={blocked}
                          onChange={() => toggle(e.category)}
                        />
                        <span>
                          <span className="font-semibold">{e.title}</span>
                          <span className="block text-sm text-ink-muted">
                            {e.summary}
                            {e.category === 'message_content' ? ' Off by default.' : ''}
                            {blocked ? ' Needs Messages.' : ''}
                          </span>
                        </span>
                      </label>
                      <button
                        type="button"
                        className="mt-2 text-sm font-semibold underline-offset-4 hover:underline"
                        aria-expanded={expanded === e.category}
                        onClick={() => setExpanded(expanded === e.category ? null : e.category)}
                      >
                        {expanded === e.category ? 'Hide details' : 'What it reads and why'}
                      </button>
                      {expanded === e.category ? (
                        <div className="mt-3">
                          <SourceExplanationView explanation={e} />
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
              <p className="mt-4 text-sm text-ink-muted">By continuing, you confirm you have read the explanation for each source you selected.</p>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="mt-4 space-y-4 leading-relaxed">
              {chosen.size === 0 ? (
                <p>You did not choose any source, so macOS would not be asked anything.</p>
              ) : (
                <>
                  <p>
                    In Phase 3, AppleEcho would now open System Settings so you can grant access for:{' '}
                    {[...chosen].map((c) => CATEGORY_NAMES[c]).join(', ')}. Here you choose what macOS answers, to see both outcomes.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <GlassButton onClick={() => void simulate('granted')} aria-pressed={simulated === 'granted'}>
                      Simulate: granted
                    </GlassButton>
                    <GlassButton onClick={() => void simulate('denied')} aria-pressed={simulated === 'denied'}>
                      Simulate: denied
                    </GlassButton>
                  </div>
                  {simulated === 'denied' ? (
                    <p className="text-sm" role="status">
                      macOS said no (simulated). AppleEcho shows these sources as “Not allowed by macOS” and leaves their scenes out rather
                      than guess. You can grant access later in System Settings.
                    </p>
                  ) : null}
                  {simulated === 'granted' ? (
                    <p className="text-sm" role="status">
                      macOS said yes (simulated). Reading is still switched off until Phase 3, so AppleEcho stays on synthetic data.
                    </p>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {step === 4 && status ? (
            <div className="mt-4 space-y-3">
              <ul className="space-y-1 text-sm" aria-label="Your choices">
                {(Object.keys(CATEGORY_NAMES) as DataCategory[]).map((c) => (
                  <li key={c} className="flex items-center gap-2">
                    {isConsentCurrent(status.consent[c], status.explanation_version) ? <Check size={15} aria-hidden /> : <span aria-hidden className="inline-block w-[15px]" />}
                    <span className="font-semibold">{CATEGORY_NAMES[c]}</span>
                    <span className="text-ink-muted">{isConsentCurrent(status.consent[c], status.explanation_version) ? 'enabled' : 'off'}</span>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-ink-muted">You can change any of this in Data &amp; privacy. AppleEcho stays in synthetic mode.</p>
            </div>
          ) : null}

          {error ? (
            <p className="mt-4 text-sm" role="alert">
              {error}
            </p>
          ) : null}

          <div className="mt-8 flex flex-wrap justify-between gap-3">
            {step > 0 && step < 4 ? (
              <GlassButton icon={<ArrowLeft size={16} />} onClick={() => setStep(step - 1)}>
                Back
              </GlassButton>
            ) : (
              <GlassButton onClick={() => navigate({ name: 'overview' })}>Not now</GlassButton>
            )}
            {step < 2 ? (
              <GlassButton variant="primary" icon={<ArrowRight size={16} />} onClick={() => setStep(step + 1)}>
                Continue
              </GlassButton>
            ) : null}
            {step === 2 ? (
              <GlassButton variant="primary" icon={<ArrowRight size={16} />} onClick={() => void saveConsent()} disabled={!status}>
                {chosen.size ? 'Confirm and continue' : 'Continue without sources'}
              </GlassButton>
            ) : null}
            {step === 3 ? (
              <GlassButton variant="primary" icon={<ArrowRight size={16} />} onClick={() => setStep(4)}>
                Continue
              </GlassButton>
            ) : null}
            {step === 4 ? (
              <GlassButton variant="primary" onClick={() => void finish()}>
                Finish
              </GlassButton>
            ) : null}
          </div>
        </GlassSurface>
      </main>
    </div>
  )
}
