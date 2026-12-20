import { act, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { describe, expect, it } from 'vitest'

import { useDataStatus } from '../data/status'
import { DataStatusProvider } from '../data/DataStatusProvider'
import { EchoDesignProvider } from '../design/provider/EchoDesignProvider'
import { setDataMode } from '../lib/api'
import { PreferencesProvider } from '../preferences/PreferencesProvider'
import { installSession } from '../test/api'
import { fakeDataApi } from '../test/fakeApi'
import { synthetic2026 } from '../wrapped/test/fixtures'
import { WrappedRoute } from './WrappedRoute'

let applyChange: ReturnType<typeof useDataStatus>['apply'] = async () => {}
function Capture() {
  const { apply } = useDataStatus()
  useEffect(() => {
    applyChange = apply
  }, [apply])
  return null
}

function setup() {
  installSession()
  const api = fakeDataApi()
  const wrappedCalls: string[] = []
  const base = api.mock.getMockImplementation()!
  api.mock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) === '/api/wrapped/2026') {
      wrappedCalls.push(api.status.generation)
      if (!api.status.records_available) return new Response(JSON.stringify({ detail: 'Real data is not available yet.', code: 'real_data_unavailable' }), { status: 409 })
      return new Response(JSON.stringify(synthetic2026), { status: 200 })
    }
    return base(input, init)
  })
  render(
    <EchoDesignProvider>
      <PreferencesProvider>
        <DataStatusProvider>
          <Capture />
          <WrappedRoute year={2026} />
        </DataStatusProvider>
      </PreferencesProvider>
    </EchoDesignProvider>,
  )
  return { api, wrappedCalls }
}

describe('Wrapped route and the data generation', () => {
  it('fetches the year under the current generation and plays it', async () => {
    const { wrappedCalls } = setup()
    expect(await screen.findByRole('heading', { name: 'Your 2026' })).toBeInTheDocument()
    expect(wrappedCalls).toEqual(['gen-synthetic-1'])
  })

  it('after a mode change, never keeps the previous generation’s story on screen', async () => {
    const { wrappedCalls } = setup()
    await screen.findByRole('heading', { name: 'Your 2026' })
    await act(() => applyChange(() => setDataMode('real')))
    // Real mode has no records in this build: the old synthetic story is gone, with an explanation.
    expect(screen.queryByRole('heading', { name: 'Your 2026' })).not.toBeInTheDocument()
    expect(await screen.findByText(/Real data is not available yet/)).toBeInTheDocument()
    await act(() => applyChange(() => setDataMode('synthetic')))
    expect(await screen.findByRole('heading', { name: 'Your 2026' })).toBeInTheDocument()
    // Fetched again for the new generation; nothing was requested while real mode was blocked.
    expect(wrappedCalls).toHaveLength(2)
    expect(new Set(wrappedCalls).size).toBe(2)
  })
})
