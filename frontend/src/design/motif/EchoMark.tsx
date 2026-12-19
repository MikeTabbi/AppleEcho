import { useId } from 'react'

interface EchoMarkProps {
  size?: number
  /** Rings breathe and a ripple travels outward. Holds still under reduced motion. */
  animated?: boolean
  /** Accessible description. Without one, the mark is decorative and hidden from screen readers. */
  label?: string
  className?: string
}

/**
 * The echo motif: a source point with rings spreading outward to one side, close together where
 * the sound begins and opening up as it travels. Wrapped scenes evolve this shape (rings become a
 * clock, contact orbs, a calendar) and the closing scene returns to it. See docs/DESIGN_SYSTEM.md.
 */
export function EchoMark({ size = 48, animated = false, label, className = '' }: EchoMarkProps) {
  const gradient = `echo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`echo-mark ${animated ? 'echo-mark--animated' : ''} ${className}`}
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--ae-accent)' }} />
          <stop offset="0.55" style={{ stopColor: 'var(--ae-accent-soft)' }} />
          <stop offset="1" style={{ stopColor: 'var(--ae-accent-alt)' }} />
        </linearGradient>
      </defs>
      <g fill="none" stroke={`url(#${gradient})`} strokeLinecap="round">
        {animated ? (
          <circle className="echo-ping" cx="44" cy="60" r="12" strokeWidth="1.5" />
        ) : null}
        <circle className="echo-ring echo-ring-1" cx="50" cy="60" r="20" strokeWidth="3.2" />
        <circle
          className="echo-ring echo-ring-2"
          cx="58"
          cy="60"
          r="33"
          strokeWidth="2.4"
          opacity="0.7"
        />
        <circle
          className="echo-ring echo-ring-3"
          cx="68"
          cy="60"
          r="47"
          strokeWidth="1.6"
          opacity="0.42"
        />
      </g>
      <circle className="echo-core" cx="44" cy="60" r="9" fill={`url(#${gradient})`} />
    </svg>
  )
}
