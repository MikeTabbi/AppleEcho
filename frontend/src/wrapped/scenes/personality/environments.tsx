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

export interface EnvironmentContext {
  byHour: readonly number[]
  peakHour: number
  twoWayCount: number
  topShares: readonly number[]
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
      <div className="absolute" style={{ left: -radius * 1.25, top: -radius * 1.25 }}>
        <HourDial byHour={context.byHour} peakHour={context.peakHour} time={time} start={1.2} reduced={reduced} size={radius * 2.5} highlight={[22, 23, 0, 1, 2, 3, 4]} />
      </div>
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
  const count = Math.min(context.twoWayCount, 60)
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

/* Text-based archetypes (Storyteller, Minimalist, Comedian) need text analytics, which is off in
 * the prototype. They get a quiet placeholder environment until Phase 6. */
function QuietEnvironment({ radius }: EnvironmentProps) {
  return <span className="lens-ring lens-ring--a absolute" style={{ width: radius, height: radius, marginLeft: -radius / 2, marginTop: -radius / 2 }} />
}

export const ENVIRONMENTS: Record<ArchetypeId, (props: EnvironmentProps) => JSX.Element> = {
  facetimer: FaceTimerEnvironment,
  night_owl: NightOwlEnvironment,
  social_butterfly: SocialButterflyEnvironment,
  loyalist: LoyalistEnvironment,
  double_texter: DoubleTexterEnvironment,
  storyteller: QuietEnvironment,
  minimalist: QuietEnvironment,
  comedian: QuietEnvironment,
}
