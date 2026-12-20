import { useEffect, useState } from 'react'

import { useDataStatus } from '../../data/status'
import { GlassSurface } from '../../design/materials/GlassSurface'
import { SegmentedControl } from '../../design/materials/SegmentedControl'
import { type ContactPrivacy, type ContactRule, fetchContactPrivacy, setContactRule } from '../../lib/api'
import { usePreferences } from '../../preferences/preferences'
import { CONTACT_DISPLAY_MODES } from '../../privacy/contacts'

/**
 * The four per-person rules are different behaviours, not strengths of one setting
 * (docs/PRIVACY.md, "Contact privacy"). They are applied by the API, so a withheld name or
 * identity never reaches the page.
 */
const RULES: readonly { value: ContactRule | 'none'; label: string; effect: string }[] = [
  { value: 'none', label: 'Show normally', effect: 'Shown with your display preference.' },
  {
    value: 'hide_name',
    label: 'Hide name',
    effect: 'Appears as an anonymous contact (“Contact C”). Their statistics still show, and the letter stays the same across the recap.',
  },
  {
    value: 'hide_identity',
    label: 'Hide identity',
    effect: 'Appears as “a hidden person” with no letter, so scenes cannot be linked. Their per-person details are withheld.',
  },
  {
    value: 'exclude_individual',
    label: 'Exclude from rankings',
    effect: 'Never shown individually (no ranking, streak or longest call). Their messages still count in your totals.',
  },
  {
    value: 'exclude_all',
    label: 'Exclude entirely',
    effect: 'Their messages and calls are left out of every number, including totals and personality rules.',
  },
]

export function ContactPrivacySection() {
  const { contactDisplay, setPreference } = usePreferences()
  const { generation, refresh } = useDataStatus()
  const [list, setList] = useState<ContactPrivacy | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    if (generation === null) return
    const controller = new AbortController()
    fetchContactPrivacy(controller.signal).then(setList, (e: unknown) => {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e))
    })
    return () => controller.abort()
  }, [generation])

  const change = async (contactId: number, rule: ContactRule | 'none') => {
    setList(await setContactRule(contactId, rule))
    refresh() // rules change the data generation
  }
  const people = list ? (showAll ? list.contacts : list.contacts.slice(0, 12)) : []

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <GlassSurface className="flex flex-col gap-4 p-6">
        <div>
          <h3 className="font-semibold">How people are written</h3>
          <p className="mt-1 text-sm text-ink-muted">
            A display preference for Wrapped, rankings and overlays. Export previews ignore it and start anonymous.
          </p>
        </div>
        <SegmentedControl
          label="Contact display"
          value={contactDisplay}
          options={CONTACT_DISPLAY_MODES.map((m) => ({ value: m.value, label: m.label }))}
          onChange={(value) => setPreference('contactDisplay', value)}
        />
        <p className="text-xs text-ink-muted">
          Example: {CONTACT_DISPLAY_MODES.find((m) => m.value === contactDisplay)?.example} (a fictional name)
        </p>
        <ul className="mt-2 space-y-2 text-sm">
          {RULES.slice(1).map((r) => (
            <li key={r.value}>
              <span className="font-semibold">{r.label}:</span> <span className="text-ink-muted">{r.effect}</span>
            </li>
          ))}
        </ul>
      </GlassSurface>

      <GlassSurface className="p-6">
        <h3 className="font-semibold">Rules for individual people</h3>
        <p className="mt-1 text-sm text-ink-muted">
          Rules belong to the current data mode{list ? ` (${list.mode})` : ''}: a rule for a synthetic person never applies to real data.
        </p>
        {error ? <p className="mt-4 text-sm">{error}</p> : null}
        {list ? (
          <ul className="mt-4 divide-y divide-ink/10" aria-label="People and their privacy rules">
            {people.map((c) => {
              const name = c.display_name ?? `Contact #${c.contact_id}`
              return (
                <li key={c.contact_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="text-sm font-semibold">{name}</span>
                  <label className="theme-select text-sm">
                    <span className="sr-only">Privacy rule for {name}</span>
                    <select value={c.rule ?? 'none'} onChange={(e) => void change(c.contact_id, e.target.value as ContactRule | 'none')}>
                      {RULES.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              )
            })}
          </ul>
        ) : !error ? (
          <p className="mt-4 text-sm" role="status">
            Loading people…
          </p>
        ) : null}
        {list && list.contacts.length > 12 ? (
          <button type="button" className="glass chip mt-3" data-tier="thin" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show fewer' : `Show all ${list.contacts.length}`}
          </button>
        ) : null}
      </GlassSurface>
    </div>
  )
}
