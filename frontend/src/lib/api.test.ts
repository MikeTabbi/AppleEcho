import { describe, expect, it } from 'vitest'

import { installSession, routeFetch, statusFixture, TEST_TOKEN } from '../test/api'
import { ApiError, fetchDataset, setConsent, setDataMode } from './api'

describe('API client', () => {
  it('sends the session token in a header, never in the URL, and omits cookies', async () => {
    installSession()
    const mock = routeFetch({ '/api/dataset': { body: { is_synthetic: true } } })
    await expect(fetchDataset()).resolves.toMatchObject({ is_synthetic: true })
    const [url, init] = mock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/dataset')
    expect(url).not.toContain(TEST_TOKEN)
    expect(init.headers).toMatchObject({ Accept: 'application/json', Authorization: `Bearer ${TEST_TOKEN}` })
    expect(init.credentials).toBe('omit')
  })

  it('sends state changes as JSON', async () => {
    installSession()
    const mock = routeFetch({ 'PUT /api/data/mode': { body: statusFixture({ mode: 'synthetic' }) } })
    await setDataMode('synthetic')
    const init = mock.mock.calls[0]?.[1] as RequestInit
    expect(init.method).toBe('PUT')
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json' })
    expect(init.body).toBe('{"mode":"synthetic"}')
  })

  it('enabling consent acknowledges the explanation version it showed', async () => {
    installSession()
    const mock = routeFetch({ 'PUT /api/data/consent/facetime': { body: statusFixture() } })
    await setConsent('facetime', true, 1)
    expect(JSON.parse(String(mock.mock.calls[0]?.[1]?.body))).toEqual({ enabled: true, acknowledged: true, explanation_version: 1 })
  })

  it("surfaces the backend's explanation and code", async () => {
    installSession()
    routeFetch({ '/api/dataset': { status: 503, body: { detail: 'No dataset found. Run `make synth`.', code: 'dataset_missing' } } })
    const error = await fetchDataset().catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 503, code: 'dataset_missing', message: expect.stringContaining('make synth') })
  })

  it('reports an ended session (a token from an earlier launch) without echoing anything', async () => {
    installSession()
    routeFetch({ '/api/dataset': { status: 401, body: { detail: 'Authentication required.', code: 'auth_required' } } })
    const error = (await fetchDataset().catch((caught: unknown) => caught)) as ApiError
    expect(error.sessionExpired).toBe(true)
    expect(error.message).toMatch(/Reload the page/)
    expect(error.message).not.toContain(TEST_TOKEN)
  })

  it('falls back to a plain message when the error is not JSON', async () => {
    installSession()
    routeFetch({ '/api/dataset': { status: 502, body: 'Bad gateway' } })
    await expect(fetchDataset()).rejects.toThrow('Request failed with status 502')
  })
})
