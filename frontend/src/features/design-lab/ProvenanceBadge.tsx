import type { ReactNode } from 'react'

import { useDataset } from '../../lib/useDataset'

const count = new Intl.NumberFormat()

/** Where the numbers come from. Synthetic data is always labelled as synthetic. */
export function ProvenanceBadge() {
  const dataset = useDataset()

  if (dataset.status === 'loading') {
    return <Pill dot="var(--ae-text-muted)">Connecting to the local API…</Pill>
  }
  if (dataset.status === 'error') {
    return (
      <Pill dot="#F59E0B" title={dataset.message}>
        Local API offline
      </Pill>
    )
  }

  const { data } = dataset
  const first = data.years[0]
  const last = data.years.at(-1)
  const years = first === last ? String(first) : `${first}–${last}`
  return (
    <Pill dot="var(--ae-accent-alt)" title={data.fingerprint ? `Dataset ${data.fingerprint.slice(0, 12)}` : undefined}>
      {/* The provenance label always shows; the details drop out on narrow screens. */}
      <span className="whitespace-nowrap font-semibold">
        {data.is_synthetic ? 'Synthetic data' : 'Data from this Mac'}
      </span>
      <span aria-hidden className="hidden sm:inline">
        ·
      </span>
      <span className="tabular hidden whitespace-nowrap sm:inline">
        {count.format(data.counts.messages)} messages
      </span>
      <span aria-hidden className="hidden md:inline">
        ·
      </span>
      <span className="hidden whitespace-nowrap md:inline">{years}</span>
    </Pill>
  )
}

function Pill({ dot, title, children }: { dot: string; title?: string; children: ReactNode }) {
  return (
    <p
      role="status"
      title={title}
      className="glass flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs"
      data-tier="thin"
    >
      <span aria-hidden className="size-2 rounded-full" style={{ background: dot }} />
      {children}
    </p>
  )
}
