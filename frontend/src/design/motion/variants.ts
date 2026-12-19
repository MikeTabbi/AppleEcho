import type { Variants } from 'motion/react'

import { duration, ease } from './tokens'

/** Content rising into place: the default entrance for text and panels. */
export const rise: Variants = {
  hidden: { opacity: 0, y: 28 },
  visible: { opacity: 1, y: 0, transition: { duration: duration.gentle, ease: ease.enter } },
}

/** Parent variant that reveals its children one after another. */
export function stagger(each = 0.07, delayChildren = 0): Variants {
  return {
    hidden: {},
    visible: { transition: { staggerChildren: each, delayChildren } },
  }
}
