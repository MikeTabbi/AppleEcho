import type { SpringName } from '../motion/tokens'

export type ThemeId =
  | 'echo-aurora'
  | 'midnight-echo'
  | 'emerald-flow'
  | 'solar-echo'
  | 'prism'
  | 'frost'

export type GlassTier = 'thin' | 'regular' | 'thick'

/**
 * A complete visual environment. Scenes never hard-code colours, lighting or motion feel:
 * they read the active theme (docs/DESIGN_SYSTEM.md, "Themes").
 */
export interface EchoTheme {
  id: ThemeId
  name: string
  mood: string
  scheme: 'dark' | 'light'
  color: {
    canvas: string // the deepest background
    canvasDeep: string // vignette at the edges
    surface: string // opaque glass replacement (reduced transparency, increased contrast)
    text: string
    textMuted: string
    accent: string
    accentAlt: string
    accentSoft: string
    glow: string // light emitted by highlights and ripples
  }
  /** Ambient light: four soft sources drifting behind everything. */
  ambient: {
    colors: readonly [string, string, string, string]
    opacity: number // peak opacity of each light source
    speed: number // drift-speed multiplier
  }
  /** Lighting for depth and 3D scenes (Phase 2) and CSS highlights. */
  lighting: { key: string; rim: string; ambient: string; intensity: number }
  /** Glass material. Legibility over the worst-case backdrop is enforced by tests. */
  glass: {
    fill: string
    fillAlpha: number
    blur: GlassTier
    saturate: number
    edgeAlpha: number
    sheenAlpha: number
    shadow: string
    shadowAlpha: number
  }
  particles: {
    palette: readonly string[]
    density: 'sparse' | 'balanced' | 'lush'
    behavior: 'drift' | 'orbit' | 'rise' | 'shimmer'
  }
  typography: {
    displayWeight: number // Bricolage Grotesque wght axis, 200–800
    displayWidth: number // wdth axis, 75–100 (%)
  }
  motion: { spring: SpringName }
}
