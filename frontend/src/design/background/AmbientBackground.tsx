/**
 * Ambient light: four soft light sources drifting slowly behind everything, a vignette, and a
 * faint grain that prevents gradient banding. Pure CSS, transform-only animation; it holds still
 * under reduced motion. A WebGL mesh-gradient renderer may replace it in Phase 2 if measurements
 * justify it (docs/PERFORMANCE.md).
 */
export function AmbientBackground() {
  return (
    <div aria-hidden className="ambient">
      <div className="ambient-light" />
      <div className="ambient-light" />
      <div className="ambient-light" />
      <div className="ambient-light" />
      <div className="ambient-vignette" />
      <div className="ambient-grain" />
    </div>
  )
}
