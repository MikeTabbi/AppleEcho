import { describe, expect, it, vi } from 'vitest'

import { ApiError, fetchDataset } from './api'

function stubFetch(body: string, status: number) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('fetchDataset', () => {
  it('requests the local dataset endpoint', async () => {
    const fetchMock = stubFetch(JSON.stringify({ is_synthetic: true }), 200)
    await expect(fetchDataset()).resolves.toMatchObject({ is_synthetic: true })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/dataset',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
    )
  })

  it("surfaces the backend's explanation", async () => {
    stubFetch(JSON.stringify({ detail: 'No dataset found. Run `make synth`.' }), 503)
    const error = await fetchDataset().catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 503, message: expect.stringContaining('make synth') })
  })

  it('falls back to a plain message when the error is not JSON', async () => {
    stubFetch('Bad gateway', 502)
    await expect(fetchDataset()).rejects.toThrow('Request failed with status 502')
  })
})
