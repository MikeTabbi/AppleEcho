import { motion, type MotionValue, useTransform } from 'motion/react'
import { type JSX, useMemo } from 'react'

import { seededRandom } from '../../engine/seed'
import type { ArchetypeId } from '../../engine/types'
import { beat, curves, springCurve } from '../kit/timeline'
import { HourDial } from './HourDial'

/**
 * One visual environment per archetype, each with its own composition and motion idea
 * (docs/WRAPPED_STORYBOARD.md, "Communication archetypes"). All are pure functions of the scene
 * clock and a seed. Sizes are in pixels around the emblem centre.
 */

/** The statistics environments may draw. Any of them can be null when its source is missing. */
export interface EnvironmentContext {
  byHour: readonly number[] | null
  peakHour: number | null
  twoWayCount: number | null
  topShares: readonly number[]
  medianLength: number | null
  laughterShare: number | null
  doubleTextShare: number | null
}

export interface EnvironmentProps {
  time: MotionValue<number>
  reduced: boolean
  radius: number
  seed: number
  context: EnvironmentContext
}

const bouncy = springCurve(0.35)

/* The FaceTimer: the rings become a lens, and call tiles drift around it on a slow carousel. */
function CallTile({ i, count, time, reduced, radius }: { i: number; count: number; time: MotionValue<number>; reduced: boolean; radius: number }) {
  const w = radius * 0.36
  const h = w * 0.64
  const style = useTransform(time, (t) => {
    const arrive = reduced ? 1 : bouncy(Math.min(1, Math.max(0, (t - 0.8 - i * 0.16) / 1.1)))
    const angle = (i / count) * Math.PI * 2 + (reduced ? 0 : t * 0.12)
    const depth = Math.sin(angle)
    return {
      x: Math.cos(angle) * radius * 1.08 * arrive - w / 2,
      y: depth * radius * 0.5 * arrive - h / 2,
      scale: (0.72 + 0.28 * ((depth + 1) / 2)) * arrive,
      z: Math.round(depth * 10),
    }
  })
  const x = useTransform(style, (s) => s.x)
  const y = useTransform(style, (s) => s.y)
  const scale = useTransform(style, (s) => s.scale)
  const zIndex = useTransform(style, (s) => s.z + 20)
  return (
    <motion.div className="call-tile" style={{ x, y, scale, zIndex, width: w, height: h }}>
      <span className="call-tile-avatar" />
      <span className="call-tile-bar" style={{ width: `${40 + ((i * 23) % 45)}%` }} />
    </motion.div>
  )
}

function FaceTimerEnvironment({ time, reduced, radius }: EnvironmentProps) {
  const lens = useTransform(time, (t) => (reduced ? 1 : bouncy(Math.min(1, Math.max(0, (t - 0.3) / 1.4)))))
  return (
    <>
      <motion.div className="lens" style={{ width: radius * 1.5, height: radius * 1.5, marginLeft: -radius * 0.75, marginTop: -radius * 0.75, scale: lens }}>
        <span className="lens-ring lens-ring--a" />
        <span className="lens-ring lens-ring--b" />
        <span className="lens-ring lens-ring--c" />
        <span className="lens-iris" />
      </motion.div>
      {Array.from({ length: 8 }, (_, i) => (
        <CallTile key={i} i={i} count={8} time={time} reduced={reduced} radius={radius} />
      ))}
    </>
  )
}

/* The Night Owl: a moon inside the rings, slow stars, and the hour dial lit through the night. */
function Star({ x, y, size, phase, time, reduced }: { x: number; y: number; size: number; phase: number; time: MotionValue<number>; reduced: boolean }) {
  const opacity = useTransform(time, (t) => (reduced ? 0.7 : (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.3 + phase))) * beat(t, 0.2 + phase * 0.3, 1)))
  return <motion.span className="star" style={{ left: x, top: y, width: size, height: size, opacity }} />
}

function NightOwlEnvironment({ time, reduced, radius, seed, context }: EnvironmentProps) {
  const stars = useMemo(() => {
    const random = seededRandom(seed)
    return Array.from({ length: 70 }, () => ({
      x: (random() - 0.5) * radius * 5,
      y: (random() - 0.5) * radius * 3.4,
      size: 1 + random() * 2.2,
      phase: random() * 6,
    }))
  }, [seed, radius])
  const moon = useTransform(time, (t) => (reduced ? 0 : (1 - beat(t, 0.2, 2.2, curves.enter)) * radius * 0.4))
  return (
    <>
      {stars.map((s, i) => (
        <Star key={i} {...s} time={time} reduced={reduced} />
      ))}
      <motion.div className="moon" style={{ width: radius * 0.9, height: radius * 0.9, marginLeft: -radius * 0.45, marginTop: -radius * 0.45, y: moon }} />
      {context.byHour && context.peakHour !== null ? (
        <div className="absolute" style={{ left: -radius * 1.25, top: -radius * 1.25 }}>
          <HourDial byHour={context.byHour} peakHour={context.peakHour} time={time} start={1.2} reduced={reduced} size={radius * 2.5} highlight={[22, 23, 0, 1, 2, 3, 4]} />
        </div>
      ) : null}
    </>
  )
}

/* The Social Butterfly: one small orb per person you had a two-way conversation with. */
function Orb({ i, time, reduced, radius, seed }: { i: number; time: MotionValue<number>; reduced: boolean; radius: number; seed: number }) {
  const spec = useMemo(() => {
    const random = seededRandom(seed + i * 7919)
    return { a: 0.6 + random() * 0.9, b: 0.5 + random() * 0.8, p: random() * 6, s: 0.25 + random() * 0.35, size: 6 + random() * 12, rx: 0.5 + random() * 0.9, ry: 0.4 + random() * 0.7 }
  }, [i, seed])
  const x = useTransform(time, (t) => Math.sin((reduced ? 0 : t) * spec.s * spec.a + spec.p) * radius * spec.rx * 1.25)
  const y = useTransform(time, (t) => Math.cos((reduced ? 0 : t) * spec.s * spec.b + spec.p * 1.3) * radius * spec.ry * 1.1)
  const opacity = useTransform(time, (t) => beat(t, reduced ? 0 : 0.4 + i * 0.05, 0.6))
  return <motion.span className="flutter-orb" style={{ x, y, opacity, width: spec.size, height: spec.size, marginLeft: -spec.size / 2, marginTop: -spec.size / 2 }} />
}

function SocialButterflyEnvironment({ time, reduced, radius, seed, context }: EnvironmentProps) {
  const count = Math.min(context.twoWayCount ?? 0, 60)
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Orb key={i} i={i} time={time} reduced={reduced} radius={radius} seed={seed} />
      ))}
    </>
  )
}

/* The Loyalist: three spheres in a close orbit, sized by their share of your one-to-one messages. */
function LoyalistEnvironment({ time, reduced, radius, context }: EnvironmentProps) {
  return (
    <>
      {context.topShares.slice(0, 3).map((share, i) => (
        <LoyalSphere key={i} i={i} share={share} time={time} reduced={reduced} radius={radius} />
      ))}
    </>
  )
}

function LoyalSphere({ i, share, time, reduced, radius }: { i: number; share: number; time: MotionValue<number>; reduced: boolean; radius: number }) {
  const size = radius * (0.25 + share * 1.1)
  const x = useTransform(time, (t) => Math.cos((reduced ? 0 : t) * 0.35 + (i * Math.PI * 2) / 3) * radius * 0.45)
  const y = useTransform(time, (t) => Math.sin((reduced ? 0 : t) * 0.35 + (i * Math.PI * 2) / 3) * radius * 0.3)
  const scale = useTransform(time, (t) => (reduced ? 1 : bouncy(Math.min(1, Math.max(0, (t - 0.6 - i * 0.3) / 1.1)))))
  return <motion.span className="contact-orb absolute" style={{ x, y, scale, width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }} />
}

/* The Double Texter: message bubbles arrive in pairs and stack up the emblem. */
function DoubleTexterEnvironment({ time, reduced, radius }: EnvironmentProps) {
  return (
    <>
      {Array.from({ length: 6 }, (_, i) => {
        const pair = Math.floor(i / 2)
        return <PairBubble key={i} i={i} pair={pair} time={time} reduced={reduced} radius={radius} />
      })}
    </>
  )
}

function PairBubble({ i, pair, time, reduced, radius }: { i: number; pair: number; time: MotionValue<number>; reduced: boolean; radius: number }) {
  const start = 0.8 + pair * 0.9 + (i % 2) * 0.22
  const p = useTransform(time, (t) => (reduced ? 1 : bouncy(Math.min(1, Math.max(0, (t - start) / 0.9)))))
  const y = useTransform(p, (v) => radius * (0.55 - pair * 0.48 - (i % 2) * 0.2) + (1 - v) * radius * 0.4)
  const opacity = useTransform(time, (t) => (reduced ? 1 : beat(t, start, 0.25)))
  const w = radius * (i % 2 ? 0.6 : 0.85)
  return (
    <motion.div className="message-bubble message-bubble--sent absolute" style={{ y, x: radius * 0.6 - w, opacity, scale: p, width: w }}>
      <span className="message-bubble-line" style={{ width: '80%' }} />
    </motion.div>
  )
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/* The Storyteller: a manuscript being written inside the rings. A serif opening quote settles, and
 * lines ink in one after another along a gentle arc; longer typical messages mean more lines. */
function ManuscriptLine({ i, count, time, reduced, radius }: { i: number; count: number; time: MotionValue<number>; reduced: boolean; radius: number }) {
  const start = 0.9 + i * 0.38
  const progress = useTransform(time, (t) => (reduced ? 1 : beat(t, start, 0.55, curves.standard)))
  const full = i === count - 1 ? 0.55 : 0.82 + 0.18 * Math.sin(i * 2.3)
  const width = useTransform(progress, (v) => `${v * full * 100}%`)
  const f = count > 1 ? i / (count - 1) : 0.5
  // Lines follow a shallow arc, like a page curving away.
  const y = (f - 0.5) * radius * 1.15
  const x = Math.sin(f * Math.PI) * radius * 0.08
  return (
    <div className="absolute" style={{ left: -radius * 0.7 + x, top: y, width: radius * 1.4, rotate: `${(f - 0.5) * -6}deg` }}>
      <motion.span className="manuscript-line" style={{ width }} />
    </div>
  )
}

function StorytellerEnvironment({ time, reduced, radius, context }: EnvironmentProps) {
  const count = clamp(Math.round((context.medianLength ?? 60) / 12), 5, 11)
  const quote = useTransform(time, (t) => (reduced ? 1 : beat(t, 0.3, 1.1, curves.enter)))
  const quoteY = useTransform(quote, (v) => (1 - v) * -radius * 0.25)
  const lastLine = 0.9 + (count - 1) * 0.38 + 0.55
  const caret = useTransform(time, (t) => (reduced ? 0.8 : t < lastLine ? 0 : 0.5 + 0.5 * Math.cos((t - lastLine) * Math.PI * 1.6)))
  const caretY = (0.5) * radius * 1.15
  return (
    <>
      <motion.span
        className="quote-mark font-narrative"
        style={{ left: -radius * 0.95, top: -radius * 1.05, fontSize: radius * 0.9, opacity: quote, y: quoteY }}
      >
        “
      </motion.span>
      {Array.from({ length: count }, (_, i) => (
        <ManuscriptLine key={i} i={i} count={count} time={time} reduced={reduced} radius={radius} />
      ))}
      <motion.span className="manuscript-caret" style={{ left: -radius * 0.7 + radius * 1.4 * 0.55 + 4, top: caretY - radius * 0.06, height: radius * 0.14, opacity: caret }} />
    </>
  )
}

/* The Minimalist: almost nothing, deliberately. One dot breathes slowly at the centre, a single
 * hairline circle draws itself once, and one short message arrives. The space is the point. */
function MinimalistEnvironment({ time, reduced, radius }: EnvironmentProps) {
  const draw = useTransform(time, (t) => (reduced ? 1 : beat(t, 0.4, 3.2, curves.inOut)))
  const offset = useTransform(draw, (v) => 1 - v)
  const breathe = useTransform(time, (t) => (reduced ? 1 : 1 + 0.06 * Math.sin((t * Math.PI * 2) / 6)))
  const dot = useTransform(time, (t) => (reduced ? 1 : bouncy(clamp((t - 0.2) / 1.2, 0, 1))))
  const dotScale = useTransform([dot, breathe], ([a, b]) => (a as number) * (b as number))
  const bubble = useTransform(time, (t) => (reduced ? 1 : beat(t, 2.4, 0.8, curves.standard)))
  const bubbleY = useTransform(bubble, (v) => radius * 0.55 + (1 - v) * 12)
  const size = radius * 0.11
  const ring = radius * 1.12
  return (
    <>
      <svg aria-hidden className="absolute overflow-visible" style={{ left: -ring, top: -ring, width: ring * 2, height: ring * 2 }} viewBox="-1 -1 2 2">
        <motion.circle r={0.995} fill="none" className="minimal-hairline" pathLength={1} strokeDasharray="1 1" style={{ strokeDashoffset: offset }} />
      </svg>
      <motion.span className="minimal-dot" style={{ width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, scale: dotScale }} />
      <motion.div className="message-bubble message-bubble--sent absolute" style={{ x: radius * 0.18, y: bubbleY, opacity: bubble, width: radius * 0.34 }}>
        <span className="message-bubble-line" style={{ width: '55%' }} />
      </motion.div>
    </>
  )
}

/* The Comedian: a laugh track. Typeset “ha”s pop in with a spring and rise, wobbling, while
 * ripples of laughter pulse out from the centre. More laughter in your messages, more of them. */
function Laugh({ i, count, time, reduced, radius, seed }: { i: number; count: number; time: MotionValue<number>; reduced: boolean; radius: number; seed: number }) {
  const spec = useMemo(() => {
    const random = seededRandom(seed + i * 104729)
    // A sunflower spread (golden angle), jittered, so the laughs fill the rings evenly.
    const angle = i * 2.39996 + (random() - 0.5) * 0.5
    const distance = Math.sqrt((i + 0.6) / count) * (0.92 + random() * 0.12)
    return {
      x: Math.cos(angle) * distance * radius * 0.95,
      y: Math.sin(angle) * distance * radius * 0.8,
      size: 0.13 + random() * 0.16,
      start: 0.5 + (i / count) * 3 + random() * 0.3,
      spin: (random() - 0.5) * 28,
      phase: random() * 6,
      text: i % 4 === 1 ? 'haha' : 'ha',
    }
  }, [i, count, seed, radius])
  const pop = useTransform(time, (t) => (reduced ? 1 : bouncy(clamp((t - spec.start) / 0.7, 0, 1))))
  const y = useTransform(time, (t) => spec.y - (reduced ? 0 : Math.max(0, t - spec.start) * radius * 0.05))
  const rotate = useTransform(time, (t) => (reduced ? spec.spin * 0.3 : spec.spin * Math.sin(t * 2.4 + spec.phase) * 0.5))
  return (
    <motion.span className="absolute top-0 left-0" style={{ x: spec.x, y, rotate, scale: pop, opacity: pop }}>
      <span className="laugh type-display" style={{ fontSize: radius * spec.size }}>
        {spec.text}
      </span>
    </motion.span>
  )
}

function LaughRipple({ start, time, reduced, radius }: { start: number; time: MotionValue<number>; reduced: boolean; radius: number }) {
  const p = useTransform(time, (t) => (reduced ? 0 : beat(t, start, 1.6, curves.ripple)))
  const scale = useTransform(p, (v) => 0.3 + v * 1.1)
  const opacity = useTransform(p, (v) => (v > 0 && v < 1 ? (1 - v) * 0.8 : 0))
  return <motion.span className="laugh-ripple" style={{ width: radius * 2, height: radius * 2, marginLeft: -radius, marginTop: -radius, scale, opacity }} />
}

function ComedianEnvironment({ time, reduced, radius, seed, context }: EnvironmentProps) {
  const count = clamp(Math.round((context.laughterShare ?? 0.1) * 40), 6, 14)
  return (
    <>
      {[0.6, 1.7, 2.8, 3.9].map((start) => (
        <LaughRipple key={start} start={start} time={time} reduced={reduced} radius={radius} />
      ))}
      {Array.from({ length: count }, (_, i) => (
        <Laugh key={i} i={i} count={count} time={time} reduced={reduced} radius={radius} seed={seed} />
      ))}
    </>
  )
}

export const ENVIRONMENTS: Record<ArchetypeId, (props: EnvironmentProps) => JSX.Element> = {
  facetimer: FaceTimerEnvironment,
  night_owl: NightOwlEnvironment,
  social_butterfly: SocialButterflyEnvironment,
  loyalist: LoyalistEnvironment,
  double_texter: DoubleTexterEnvironment,
  storyteller: StorytellerEnvironment,
  minimalist: MinimalistEnvironment,
  comedian: ComedianEnvironment,
}
