/**
 * Compositing layers, back to front. Wrapped scenes stack the same way (docs/WRAPPED_ARCHITECTURE.md):
 * ambient light, then the optional 3D canvas, then DOM content, then controls, then overlays.
 */
export const layers = {
  ambient: 0,
  scene3d: 10,
  content: 20,
  chrome: 30,
  overlay: 40,
} as const
