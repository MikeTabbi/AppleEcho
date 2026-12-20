import type { SourceExplanation } from '../../lib/api'

const OS_PERMISSION: Record<SourceExplanation['os_permission'], string> = {
  full_disk_access: 'Expected to need Full Disk Access',
  contacts: 'Expected to need Contacts access',
  same_as_messages: 'Uses the same access as Messages',
}

/** Everything AppleEcho says about a source before asking for consent. */
export function SourceExplanationView({ explanation }: { explanation: SourceExplanation }) {
  const rows: [string, string][] = [
    ['Why AppleEcho needs it', explanation.why],
    ['Message text', explanation.needs_message_content ? 'Required: this source reads what messages say.' : 'Not read. Metadata only.'],
    ['How it is processed', explanation.processing],
    ['What is stored', explanation.storage],
    ['Turning it off', explanation.revoke],
    ['Deleting AppleEcho’s data', explanation.delete],
  ]
  return (
    <div className="space-y-4 text-sm">
      <p>{explanation.summary}</p>
      <div>
        <p className="text-eyebrow uppercase text-ink-muted">What AppleEcho would read</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-5">
          {explanation.accesses.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </div>
      <div>
        <p className="text-eyebrow uppercase text-ink-muted">Features that depend on it</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-5">
          {explanation.features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
      <dl className="space-y-3">
        {rows.map(([term, detail]) => (
          <div key={term}>
            <dt className="font-semibold">{term}</dt>
            <dd className="text-ink-muted">{detail}</dd>
          </div>
        ))}
        <div>
          <dt className="font-semibold">macOS permission · {OS_PERMISSION[explanation.os_permission]}</dt>
          <dd className="text-ink-muted">{explanation.os_permission_note}</dd>
        </div>
      </dl>
      <p className="glass rounded-2xl px-3 py-2 text-xs" data-tier="thin">
        Enabling a source here is your consent inside AppleEcho. It is separate from macOS permissions: it does not grant one,
        and turning a source off does not revoke one. Manage those in System Settings → Privacy &amp; Security.
      </p>
    </div>
  )
}
