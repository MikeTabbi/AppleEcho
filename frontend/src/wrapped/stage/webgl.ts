let cached: boolean | null = null

/** Whether this browser can create a WebGL context. Checked once; the probe context is released. */
export function webglAvailable(): boolean {
  if (cached !== null) return cached
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    cached = Boolean(gl)
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    cached = false
  }
  return cached
}

export type RendererChoice = 'webgl' | 'svg'

/** `?renderer=svg` or `?renderer=webgl` forces a renderer (the comparison experiment, QA). */
export function rendererFromUrl(search = window.location.search): RendererChoice | null {
  const value = new URLSearchParams(search).get('renderer')
  return value === 'svg' || value === 'webgl' ? value : null
}
