import { useId, useState } from 'react'

import { CATEGORY_NAMES } from '../../data/coverage'
import { GlassButton } from '../../design/materials/GlassButton'
import { GlassSurface } from '../../design/materials/GlassSurface'
import { type CategoryConsent, isConsentCurrent, type SourceExplanation } from '../../lib/api'
import { Dialog } from '../../wrapped/scenes/kit/Dialog'
import { SourceExplanationView } from './SourceExplanationView'

interface SourceConsentCardProps {
  explanation: SourceExplanation
  consent: CategoryConsent
  /** The explanation version the API shows now. Consent given to an older one no longer counts. */
  currentVersion: number
  /** Why enabling is not possible right now (for example, content analytics without Messages). */
  blockedBy: string | null
  onEnable: () => Promise<void>
  onDisable: () => Promise<void>
}

/**
 * One source's application-level consent. Enabling always goes through the full explanation and
 * an explicit confirmation; turning off is one step. Nothing here touches a macOS permission.
 */
export function SourceConsentCard({ explanation, consent, currentVersion, blockedBy, onEnable, onDisable }: SourceConsentCardProps) {
  const [open, setOpen] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const checkbox = useId()
  const name = CATEGORY_NAMES[explanation.category]
  const active = isConsentCurrent(consent, currentVersion)
  const outdated = consent.enabled && !active

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  return (
    <GlassSurface className="flex flex-col gap-4 p-5" data-source={explanation.category}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{explanation.title}</h3>
          <p className="mt-1 text-sm text-ink-muted">{explanation.summary}</p>
        </div>
        <span className="glass shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold" data-tier="thin" data-consent={active ? 'enabled' : outdated ? 'outdated' : 'off'}>
          {active ? 'Enabled' : outdated ? 'Review needed' : 'Off'}
        </span>
      </div>
      {explanation.category === 'message_content' ? (
        <p className="text-xs text-ink-muted">Off by default. Every other statistic works without reading message text.</p>
      ) : null}
      {outdated ? (
        <p className="text-xs text-ink-muted">What AppleEcho says about this source has changed since you agreed. It stays off until you review it again.</p>
      ) : null}
      {blockedBy && !active ? <p className="text-xs text-ink-muted">{blockedBy}</p> : null}
      <div className="mt-auto flex flex-wrap gap-2">
        {active ? (
          <GlassButton onClick={() => void run(onDisable)} disabled={busy}>
            Turn off {name}
          </GlassButton>
        ) : (
          <GlassButton
            variant="primary"
            onClick={() => {
              setConfirmed(false)
              setOpen(true)
            }}
            disabled={busy || blockedBy !== null}
          >
            {outdated ? 'Review again' : 'Review and enable'}
          </GlassButton>
        )}
        {outdated ? (
          <GlassButton onClick={() => void run(onDisable)} disabled={busy}>
            Turn off {name}
          </GlassButton>
        ) : null}
        {active ? (
          <GlassButton onClick={() => setOpen(true)}>What it reads</GlassButton>
        ) : null}
      </div>

      <Dialog open={open} onClose={() => setOpen(false)} title={explanation.title} className="max-w-xl" compact scroll>
        <SourceExplanationView explanation={explanation} />
        {!active ? (
          <div className="mt-5 flex flex-col gap-3">
            <label htmlFor={checkbox} className="flex items-start gap-2 text-sm">
              <input id={checkbox} type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              <span>I have read what AppleEcho would read from {name} and how it is used.</span>
            </label>
            <GlassButton
              variant="primary"
              disabled={!confirmed || busy}
              onClick={() =>
                void run(async () => {
                  await onEnable()
                  setOpen(false)
                })
              }
            >
              Enable {name}
            </GlassButton>
          </div>
        ) : null}
      </Dialog>
    </GlassSurface>
  )
}
