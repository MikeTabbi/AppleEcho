import type { ComponentPropsWithoutRef } from 'react'

import type { GlassTier } from '../themes/types'

type GlassSurfaceProps = ComponentPropsWithoutRef<'div'> & {
  /** Blur strength. Defaults to the active theme's tier. */
  tier?: GlassTier
}

/**
 * A translucent panel. CSS glass approximates refraction with backdrop blur and saturation; it is
 * not Apple's native Liquid Glass. Becomes solid under reduced transparency or increased contrast.
 */
export function GlassSurface({ tier, className = '', ...rest }: GlassSurfaceProps) {
  return <div data-tier={tier} className={`glass ${className}`} {...rest} />
}
