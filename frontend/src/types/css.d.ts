import 'react'

declare module 'react' {
  interface CSSProperties {
    /** CSS custom properties, e.g. style={{ '--orb-1': color }}. */
    [variable: `--${string}`]: string | number | undefined
  }
}
