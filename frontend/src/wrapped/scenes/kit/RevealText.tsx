import { motion, type MotionValue, useTransform } from 'motion/react'

import { beat, curves, REDUCED_FADE } from './timeline'

interface RevealTextProps {
  time: MotionValue<number>
  text: string
  start: number
  /** Seconds between words. */
  each?: number
  reduced: boolean
  className?: string
  as?: 'p' | 'h2' | 'span'
}

function Word({
  time,
  word,
  start,
  reduced,
}: {
  time: MotionValue<number>
  word: string
  start: number
  reduced: boolean
}) {
  const p = useTransform(time, (t) =>
    reduced ? beat(t, start, REDUCED_FADE, curves.standard) : beat(t, start, 0.9, curves.enter),
  )
  const opacity = p
  const y = useTransform(p, (v) => (reduced ? 0 : (1 - v) * 18))
  return (
    <motion.span className="inline-block will-change-transform" style={{ opacity, y }}>
      {word}
    </motion.span>
  )
}

/**
 * A sentence that rises word by word. The full sentence is in the accessibility tree once; the
 * animated words are hidden from screen readers. Under reduced motion it fades in whole.
 */
export function RevealText({ time, text, start, each = 0.07, reduced, className = '', as = 'p' }: RevealTextProps) {
  const Tag = as
  const words = text.split(' ')
  return (
    <Tag className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {words.map((word, i) => (
          <span key={`${word}-${i}`}>
            <Word time={time} word={word} start={reduced ? start : start + i * each} reduced={reduced} />
            {i < words.length - 1 ? ' ' : null}
          </span>
        ))}
      </span>
    </Tag>
  )
}
