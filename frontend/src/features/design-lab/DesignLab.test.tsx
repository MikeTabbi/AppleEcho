import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { EchoDesignProvider } from '../../design/provider/EchoDesignProvider'
import type { DatasetInfo } from '../../lib/api'
import { DesignLab } from './DesignLab'

const dataset: DatasetInfo = {
  source: 'synthetic',
  is_synthetic: true,
  schema_version: 1,
  generator: 'appleecho.synthetic',
  generator_version: '1',
  seed: 2026,
  fingerprint: '0123456789abcdef',
  timezone: 'America/New_York',
  years: [2025, 2026],
  first_event_local: '2025-01-01T00:04:10-05:00',
  last_event_local: '2026-12-31T23:40:00-05:00',
  counts: { contacts: 32, conversations: 37, group_conversations: 5, messages: 32356, calls: 1934 },
}

function respondWith(body: string, status: number) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })))
}

const renderLab = () =>
  render(
    <EchoDesignProvider>
      <DesignLab />
    </EchoDesignProvider>,
  )

describe('Design Lab', () => {
  it('labels synthetic numbers as synthetic', async () => {
    respondWith(JSON.stringify(dataset), 200)
    renderLab()
    const badge = await screen.findByText('Synthetic data')
    const pill = badge.closest('[role="status"]')
    expect(pill).toHaveTextContent(`${new Intl.NumberFormat().format(32356)} messages`)
    expect(pill).toHaveTextContent('2025–2026')
  })

  it('says plainly when the local API is offline', async () => {
    respondWith('proxy error', 502)
    renderLab()
    expect(await screen.findByText('Local API offline')).toBeInTheDocument()
  })

  it('switches the whole page to another theme', async () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})))
    renderLab()
    await userEvent.click(screen.getByRole('radio', { name: /Solar Echo/ }))
    expect(document.documentElement.dataset.theme).toBe('solar-echo')
    expect(screen.getByRole('heading', { name: 'Solar Echo, measured' })).toBeInTheDocument()
  })

  it('has a single h1, landmarks and a skip link', () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})))
    renderLab()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
    expect(screen.getByRole('contentinfo')).toHaveTextContent('not affiliated with')
  })
})
