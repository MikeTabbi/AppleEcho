import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DataStatusProvider } from '../../data/DataStatusProvider'
import { EchoDesignProvider } from '../../design/provider/EchoDesignProvider'
import { datasetFixture, installSession, routeFetch, statusFixture } from '../../test/api'
import { DesignLab } from './DesignLab'

const renderLab = () =>
  render(
    <EchoDesignProvider>
      <DataStatusProvider>
        <DesignLab />
      </DataStatusProvider>
    </EchoDesignProvider>,
  )

describe('Design Lab', () => {
  it('labels synthetic numbers as synthetic', async () => {
    installSession()
    routeFetch({ '/api/data/status': { body: statusFixture() }, '/api/dataset': { body: datasetFixture } })
    renderLab()
    const pill = (await screen.findByText('Synthetic data')).closest('a')
    await vi.waitFor(() => expect(pill).toHaveTextContent('32,356 messages'))
    expect(pill).toHaveTextContent('2025–2026')
  })

  it('says plainly when the local API is offline', async () => {
    installSession()
    routeFetch({ '/api/data/status': { status: 502, body: 'proxy error' } })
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
