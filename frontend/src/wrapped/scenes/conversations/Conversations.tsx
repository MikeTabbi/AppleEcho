import { motion, type MotionValue, useMotionValue, useSpring, useTransform } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'

import { spring } from '../../../design/motion/tokens'
import { useQuality } from '../../engine/quality'
import { seededRandom } from '../../engine/seed'
import { formatCount, formatPercent } from '../../engine/format'
import type { SceneProps } from '../../engine/types'
import { CountUp } from '../kit/CountUp'
import { useStageGeometry, type StageGeometry } from '../kit/geometry'
import { useInteractionPause } from '../kit/interaction'
import { RevealText } from '../kit/RevealText'
import { beat, curves, springCurve, useReveal } from '../kit/timeline'
import { ParticleField } from './ParticleField'

export interface ConversationsData {
  total: number
  sent: number
  received: number
}

const BUBBLES = 14
const GATHER_AT = 4.5
const bouncy = springCurve(0.35)

interface BubbleSpec {
  sent: boolean
  /** Where it enters, in stage units (bubble 0 is born from the echo core at the centre). */
  sx: number
  sy: number
  /** Where it floats before gathering. */
  fx: number
  fy: number
  delay: number
  width: number
  lines: number
}

function bubbleSpecs(seed: number, sentShare: number, g: StageGeometry): BubbleSpec[] {
  const random = seededRandom(seed ^ 0x5eed)
  const halfW = g.width / 2 / g.u
  const halfH = g.height / 2 / g.u
  return Array.from({ length: BUBBLES }, (_, i) => {
    const sent = i === 0 ? true : random() < sentShare
    const side = sent ? 1 : -1
    const angle = (i / BUBBLES) * Math.PI * 2 + random() * 0.3
    const spread = g.wide ? 1 : 0.8
    return {
      sent,
      sx: i === 0 ? 0 : side * (halfW + 0.3),
      sy: i === 0 ? 0 : (random() - 0.5) * halfH * 1.6,
      fx: Math.cos(angle) * (0.82 + random() * 0.38) * spread * (g.wide ? 1.35 : 1),
      fy: Math.sin(angle) * (0.62 + random() * 0.3) * spread,
      delay: i === 0 ? 0.25 : 0.6 + i * 0.22 + random() * 0.15,
      width: 0.2 + random() * 0.14,
      lines: 1 + Math.floor(random() * 2),
    }
  })
}

function Bubble({ spec, time, g, reduced }: { spec: BubbleSpec; time: MotionValue<number>; g: StageGeometry; reduced: boolean }) {
  const x = useTransform(time, (t) => {
    if (reduced) return spec.fx * g.u
    const arrive = bouncy(Math.min(1, Math.max(0, (t - spec.delay) / 1.2)))
    const gather = beat(t, GATHER_AT + spec.delay * 0.08, 0.7, curves.exit)
    const float = Math.sin(t * 0.9 + spec.delay * 3) * 0.02
    const fx = spec.sx + (spec.fx - spec.sx) * arrive + float
    return (fx * (1 - gather)) * g.u
  })
  const y = useTransform(time, (t) => {
    if (reduced) return spec.fy * g.u
    const arrive = bouncy(Math.min(1, Math.max(0, (t - spec.delay) / 1.2)))
    const gather = beat(t, GATHER_AT + spec.delay * 0.08, 0.7, curves.exit)
    const float = Math.cos(t * 0.8 + spec.delay * 2) * 0.025
    const fy = spec.sy + (spec.fy - spec.sy) * arrive + float
    return (fy * (1 - gather)) * g.u
  })
  const scale = useTransform(time, (t) => {
    const born = spec.sx === 0 ? bouncy(Math.min(1, Math.max(0, (t - spec.delay) / 1.0))) : 1
    const gather = beat(t, GATHER_AT + spec.delay * 0.08, 0.7, curves.exit)
    return reduced ? 1 : born * (1 - gather * 0.9)
  })
  const opacity = useTransform(time, (t) => {
    if (reduced) return t < GATHER_AT ? beat(t, 0, 0.5) : 1 - beat(t, GATHER_AT, 0.5)
    return beat(t, spec.delay, 0.25, curves.standard) * (1 - beat(t, GATHER_AT + 0.35 + spec.delay * 0.08, 0.35))
  })
  const w = spec.width * g.u
  return (
    <motion.div
      aria-hidden
      className={`message-bubble ${spec.sent ? 'message-bubble--sent' : 'message-bubble--received'}`}
      style={{ x, y, scale, opacity, width: w, marginLeft: -w / 2, marginTop: -0.05 * g.u }}
    >
      {Array.from({ length: spec.lines }, (_, i) => (
        <span key={i} className="message-bubble-line" style={{ width: `${i === spec.lines - 1 ? 58 : 88}%` }} />
      ))}
    </motion.div>
  )
}

/**
 * Scene 2. Bubbles stream in (received from the left, sent from the right), the first one born from
 * the echo core; particles in the same proportions curve in and settle into a ring; everything
 * gathers and the total counts up. Selecting the number parts the ring into sent and received.
 */
export function Conversations({ data, time, reducedMotion: reduced, seed }: SceneProps<ConversationsData>) {
  const g = useStageGeometry()
  const { particles, maxDpr } = useQuality()
  const [open, setOpen] = useState(false)
  useInteractionPause(open)
  const sentShare = data.sent / data.total
  const specs = useMemo(() => bubbleSpecs(seed, sentShare, g), [seed, sentShare, g])

  const splitTarget = useMotionValue(0)
  const split = useSpring(splitTarget, reduced ? { duration: 0 } : spring.gentle)
  useEffect(() => {
    splitTarget.set(open ? 1 : 0)
  }, [open, splitTarget])

  const eyebrow = useReveal(time, 0.2, 0.8, reduced, { y: 10 })
  const number = useReveal(time, GATHER_AT + 0.35, 1.0, reduced, { y: 0, scale: 0.86 })
  const hint = useReveal(time, 7.6, 0.8, reduced, { y: 8 })
  const particleCount = Math.round((g.wide ? 760 : 460) * particles)
  const receivedShare = data.received / data.total

  return (
    <div className="scene-root">
      <ParticleField
        time={time}
        split={split}
        seed={seed}
        count={particleCount}
        sentShare={sentShare}
        reduced={reduced}
        maxDpr={maxDpr}
      />
      <div key={`${g.width}x${g.height}`} className="absolute top-1/2 left-1/2">
        {specs.map((spec, i) => (
          <Bubble key={i} spec={spec} time={time} g={g} reduced={reduced} />
        ))}
      </div>

      <div className="relative flex h-full flex-col items-center justify-center px-6 text-center">
        <motion.p className="text-eyebrow absolute top-[13cqh] uppercase" style={eyebrow}>
          A year of conversations
        </motion.p>
        <motion.div style={number} className="flex flex-col items-center">
          <button
            type="button"
            className="stat-button pointer-events-auto"
            aria-expanded={open}
            aria-controls="conversations-breakdown"
            onClick={() => setOpen((v) => !v)}
          >
            <span className="sr-only">
              {formatCount(data.total)} messages. {open ? 'Hide' : 'Show'} sent and received.
            </span>
            <CountUp
              time={time}
              value={data.total}
              start={GATHER_AT + 0.35}
              length={2.0}
              reduced={reduced}
              format={formatCount}
              className="type-display text-hero block"
            />
          </button>
        </motion.div>
        <RevealText
          time={time}
          text="messages, back and forth."
          start={6.4}
          reduced={reduced}
          className="font-narrative text-narrative mt-2 italic"
        />
        <motion.p className="glass mt-6 rounded-full px-3.5 py-1.5 text-xs" data-tier="thin" style={hint}>
          {open ? 'Select the number again to bring them back together' : 'Select the number to see who sent what'}
        </motion.p>
      </div>

      <div id="conversations-breakdown" aria-live="polite">
        {open ? (
          <>
            <SplitLabel side="left" g={g} label="Received" count={data.received} share={receivedShare} />
            <SplitLabel side="right" g={g} label="Sent" count={data.sent} share={sentShare} />
            <motion.div
              className="split-bar"
              initial={{ opacity: 0, scaleX: 0.4 }}
              animate={{ opacity: 1, scaleX: 1 }}
              transition={spring.gentle}
              aria-hidden
            >
              <span className="split-bar-received" style={{ width: `${receivedShare * 100}%` }} />
              <span className="split-bar-sent" style={{ width: `${sentShare * 100}%` }} />
            </motion.div>
          </>
        ) : null}
      </div>
    </div>
  )
}

function SplitLabel({ side, g, label, count, share }: { side: 'left' | 'right'; g: StageGeometry; label: string; count: number; share: number }) {
  const offset = g.wide ? 1.12 * g.u : 0
  const style = g.wide
    ? { left: `calc(50% ${side === 'left' ? '-' : '+'} ${offset}px)`, top: '50%' }
    : { left: '50%', top: side === 'left' ? '22%' : '74%' }
  return (
    <motion.div
      className="split-label glass"
      data-tier="thin"
      data-side={side}
      style={style}
      initial={{ opacity: 0, x: side === 'left' ? -20 : 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={spring.gentle}
    >
      <span className="text-eyebrow uppercase">{label}</span>
      <span className="type-display text-title tabular">{formatCount(count)}</span>
      <span className="tabular text-sm">{formatPercent(share)} of all messages</span>
    </motion.div>
  )
}
