import type { ReactNode } from 'react'

import { hasSession } from '../lib/session'
import { useDataset } from '../lib/useDataset'
import { useDataStatus } from './status'

const count = new Intl.NumberFormat('en-US')

/**
 * The active data mode, on every screen (docs/DATA_ACCESS.md). Synthetic data is always labelled
 * synthetic; real mode is labelled even when it has nothing to show; a simulated source state says
 * so. It links to Data & privacy, where the mode is changed.
 */
export function DataModeBadge({ compact = false }: { compact?: boolean }) {
  const { state } = useDataStatus()
  const dataset = useDataset()

  if (!hasSession()) {
    return (
      <Pill dot="#F59E0B" href="#/settings">
        No session · reload the page
      </Pill>
    )
  }
  if (state.status === 'loading') return <Pill dot="var(--ae-text-muted)">Connecting to the local API…</Pill>
  if (state.status === 'error') {
    return (
      <Pill dot="#F59E0B">{state.sessionExpired ? 'Session ended · reload the page' : 'Local API offline'}</Pill>
    )
  }

  const { data } = state
  const simulated = data.synthetic_preview.disabled.length > 0 || data.synthetic_preview.text_analytics
  const label = data.mode === 'synthetic' ? 'Synthetic data' : data.records_available ? 'Data from this Mac' : 'Real mode · no data yet'
  const details =
    dataset.status === 'ready'
      ? [`${count.format(dataset.data.counts.messages)} messages`, yearsLabel(dataset.data.years)]
      : []
  return (
    <Pill dot={data.mode === 'synthetic' ? 'var(--ae-accent-alt)' : 'var(--ae-accent)'} href="#/settings" mode={data.mode}>
      <span className="whitespace-nowrap font-semibold">{label}</span>
      {simulated ? <span className="whitespace-nowrap">· simulation</span> : null}
      {!compact
        ? details.map((d, i) => (
            <span key={d} className={`tabular hidden whitespace-nowrap ${i === 0 ? 'sm:inline' : 'md:inline'}`}>
              · {d}
            </span>
          ))
        : null}
    </Pill>
  )
}

function yearsLabel(years: number[]): string {
  const first = years[0]
  const last = years.at(-1)
  return first === last ? String(first) : `${first}–${last}`
}

function Pill({ dot, href, mode, children }: { dot: string; href?: string; mode?: string; children: ReactNode }) {
  const body = (
    <>
      <span aria-hidden className="size-2 rounded-full" style={{ background: dot }} />
      {children}
    </>
  )
  const className = 'glass flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs'
  return href ? (
    <a href={href} className={className} data-tier="thin" data-mode={mode}>
      <span className="sr-only">Data mode: </span>
      {body}
    </a>
  ) : (
    <p role="status" className={className} data-tier="thin">
      {body}
    </p>
  )
}
