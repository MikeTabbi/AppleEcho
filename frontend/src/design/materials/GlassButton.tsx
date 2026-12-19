import { type HTMLMotionProps, motion } from 'motion/react'
import type { PointerEvent, ReactNode } from 'react'

import { spring } from '../motion/tokens'

type ButtonBaseProps = Omit<HTMLMotionProps<'button'>, 'children'>

type GlassButtonProps = ButtonBaseProps & {
  variant?: 'primary' | 'secondary'
  size?: 'md' | 'lg'
  icon?: ReactNode
  children: ReactNode
}

/** Moves the specular highlight to the pointer: light catching the glass where you touch it. */
function withSpecular(handler: ButtonBaseProps['onPointerMove']) {
  return (event: PointerEvent<HTMLButtonElement>) => {
    const button = event.currentTarget
    const bounds = button.getBoundingClientRect()
    button.style.setProperty('--px', `${event.clientX - bounds.left}px`)
    button.style.setProperty('--py', `${event.clientY - bounds.top}px`)
    handler?.(event)
  }
}

export function GlassButton({
  variant = 'secondary',
  size = 'md',
  icon,
  children,
  className = '',
  onPointerMove,
  ...rest
}: GlassButtonProps) {
  return (
    <motion.button
      type="button"
      data-variant={variant}
      data-size={size}
      className={`glass glass-button ${className}`}
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.96 }}
      transition={spring.press}
      onPointerMove={withSpecular(onPointerMove)}
      {...rest}
    >
      {icon ? (
        <span aria-hidden className="glass-button-icon">
          {icon}
        </span>
      ) : null}
      <span className="relative">{children}</span>
    </motion.button>
  )
}

type GlassIconButtonProps = ButtonBaseProps & {
  /** Accessible name; also shown as a tooltip. Required because the button has no text. */
  label: string
  icon: ReactNode
}

export function GlassIconButton({
  label,
  icon,
  className = '',
  onPointerMove,
  ...rest
}: GlassIconButtonProps) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      className={`glass glass-button glass-icon-button ${className}`}
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.92 }}
      transition={spring.press}
      onPointerMove={withSpecular(onPointerMove)}
      {...rest}
    >
      <span aria-hidden className="relative">
        {icon}
      </span>
    </motion.button>
  )
}
