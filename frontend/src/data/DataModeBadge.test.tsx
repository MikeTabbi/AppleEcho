import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { installSession, routeFetch, statusFixture, datasetFixture } from '../test/api'
import { DataModeBadge } from './DataModeBadge'
import { DataStatusProvider } from './DataStatusProvider'

const renderBadge = () =>
  render(
    <DataStatusProvider>
      <DataModeBadge />
    </DataStatusProvider>,
  )

describe('data mode badge', () => {
  it('labels synthetic data and links to Data & privacy', async () => {
    installSession()
    routeFetch({ '/api/data/status': { body: statusFixture() }, '/api/dataset': { body: datasetFixture } })
    renderBadge()
    const link = (await screen.findByText('Synthetic data')).closest('a')
    expect(link).toHaveAttribute('href', '#/settings')
    expect(link).toHaveAttribute('data-mode', 'synthetic')
  })

  it('says when a source is being simulated', async () => {
    installSession()
    routeFetch({ '/api/data/status': { body: statusFixture({ synthetic_preview: { disabled: ['facetime'], text_analytics: false } }) }, '/api/dataset': { body: datasetFixture } })
    renderBadge()
    expect(await screen.findByText('· simulation')).toBeInTheDocument()
  })

  it('labels real mode even when it has nothing to show, and never fetches a dataset for it', async () => {
    installSession()
    const mock = routeFetch({ '/api/data/status': { body: statusFixture({ mode: 'real', records_available: false, blocked_reason: 'phase_3_not_authorized' }) } })
    renderBadge()
    expect(await screen.findByText('Real mode · no data yet')).toBeInTheDocument()
    expect(mock.mock.calls.map((c) => c[0])).not.toContain('/api/dataset')
  })

  it('tells the user to reload when the page has no session or the session ended', async () => {
    installSession(null)
    routeFetch({})
    const { unmount } = renderBadge()
    expect(screen.getByText('No session · reload the page')).toBeInTheDocument()
    unmount()
    installSession()
    routeFetch({ '/api/data/status': { status: 401, body: { detail: 'Authentication required.', code: 'auth_required' } } })
    renderBadge()
    expect(await screen.findByText('Session ended · reload the page')).toBeInTheDocument()
  })
})
