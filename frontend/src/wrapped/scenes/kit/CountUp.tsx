import { motion, type MotionValue, useTransform } from 'motion/react'

import { beat } from './timeline'

interface CountUpProps {
  time: MotionValue<number>
  value: number
  start: number
  length: number
  reduced: boolean
  format: (value: number) => string
  className?: string
}

/** Approaches fast and lands softly, without ever passing the true value. */
const countCurve = (x: number) => 1 - Math.pow(1 - x, 4)

/**
 * A number that accumulates on the scene clock. The visible digits are decorative (aria-hidden):
 * the scene's sentence carries the value for screen readers, announced once.
 * Under reduced motion the final value is shown from the start (its container fades in).
 */
export function CountUp({ time, value, start, length, reduced, format, className = '' }: CountUpProps) {
  const text = useTransform(time, (t) =>
    reduced ? format(value) : format(value * beat(t, start, length, countCurve)),
  )
  return (
    <motion.span aria-hidden className={`tabular ${className}`}>
      {text}
    </motion.span>
  )
}
