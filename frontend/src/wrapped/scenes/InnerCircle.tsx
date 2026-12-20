import { motion, type MotionValue, useSpring, useTransform } from 'motion/react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'

import type { ContactLabel } from '../../privacy/contacts'

import {
  formatCount,
  formatDurationShort,
  formatPercent,
  monthName,
} from '../engine/format'
import type { ContactDetail, SceneProps } from '../engine/types'
import { orbitLayout } from '../stage/rings'
import { arrivalTime, orbitPoint } from './innerCircleMath'
import { type LabelPlacement, layoutLabels } from './labelLayout'
import { usePlayerActions } from './kit/actions'
import { Dialog } from './kit/Dialog'
import { type StageGeometry, toPixels, useStageGeometry } from './kit/geometry'
import { RevealText } from './kit/RevealText'
import { beat, curves, springCurve, useReveal } from './kit/timeline'

const bouncy = springCurve(0.3)

/** A ranked person as the scene may show them: statistics plus a label from the privacy layer. */
export type CirclePerson = ContactDetail & { label: ContactLabel }

export interface InnerCircleData {
  top: CirclePerson[]
  daysInYear: number
}

const LABEL_FALLBACK = { width: 150, height: 30 }

const sphereDiameter = (messages: number, max: number, g: StageGeometry) =>
  (0.15 + 0.2 * Math.sqrt(messages / max)) * g.u * (g.wide ? 1 : 0.9)

const ariaFor = (c: CirclePerson) =>
  `${c.label.text}, number ${c.rank}, ${formatCount(c.messages_total)} messages exchanged. Show details.`

/** "1,234" or "Not available": a withheld statistic is never shown as zero. */
const countOr = (value: number | null, unit?: [string, string]) =>
  value === null ? 'Not available' : unit ? `${formatCount(value)} ${value === 1 ? unit[0] : unit[1]}` : formatCount(value)

function Sphere({
  contact,
  max,
  time,
  g,
  reduced,
  onSelect,
}: {
  contact: CirclePerson
  max: number
  time: MotionValue<number>
  g: StageGeometry
  reduced: boolean
  onSelect: (contact: CirclePerson) => void
}) {
  // On phones the names are a list under the orbits (ContactList), which is also the keyboard path.
  const labelled = g.wide
  const diameter = sphereDiameter(contact.messages_total, max, g)
  const point = useTransform(time, (t) => orbitPoint(contact.rank, t, g.aspect, reduced))
  const x = useTransform(point, (p) => p.x * g.u)
  const y = useTransform(point, (p) => p.y * g.u)
  const depthScale = useTransform(point, (p) => 0.8 + 0.2 * ((p.depth + 1) / 2))
  const zIndex = useTransform(point, (p) => Math.round(100 + p.depth * 50))
  const arrive = arrivalTime(contact.rank)
  const appear = useTransform(time, (t) => (reduced ? beat(t, 0.3, 0.5) : beat(t, arrive, 0.5, curves.standard)))
  const scale = useTransform(time, (t) =>
    reduced ? 1 : bouncy(Math.min(1, Math.max(0, (t - arrive) / 1.1))),
  )
  const combined = useTransform([scale, depthScale], ([a, b]) => (a as number) * (b as number))
  const ripple = useTransform(time, (t) => (reduced ? 0 : beat(t, arrive + 0.2, 1.4, curves.ripple)))
  const rippleScale = useTransform(ripple, (v) => 1 + v * 1.6)
  const rippleOpacity = useTransform(ripple, (v) => (v > 0 && v < 1 ? (1 - v) * 0.7 : 0))

  return (
    <motion.div className="absolute top-0 left-0" style={{ x, y, zIndex, opacity: appear }}>
      <motion.span
        aria-hidden
        className="orbit-ripple"
        style={{ width: diameter, height: diameter, marginLeft: -diameter / 2, marginTop: -diameter / 2, scale: rippleScale, opacity: rippleOpacity }}
      />
      <motion.button
        type="button"
        className="contact-orb pointer-events-auto"
        data-rank={contact.rank}
        style={{ width: diameter, height: diameter, marginLeft: -diameter / 2, marginTop: -diameter / 2, scale: combined }}
        whileHover={{ filter: 'brightness(1.12)' }}
        onClick={() => onSelect(contact)}
        aria-label={labelled ? ariaFor(contact) : undefined}
        aria-hidden={labelled ? undefined : true}
        tabIndex={labelled ? undefined : -1}
      >
        {contact.label.initial ? (
          <span aria-hidden className="contact-orb-initial type-display" style={{ fontSize: diameter * 0.36 }}>
            {contact.label.initial}
          </span>
        ) : null}
      </motion.button>
    </motion.div>
  )
}

/**
 * Name labels live in their own layer above every sphere, so a sphere passing in front can never
 * cover a name. Each frame, `layoutLabels` moves a label above or further below its sphere only
 * when its preferred spot would overlap another label or sphere; a spring smooths the move.
 */
function OrbitLabel({
  contact,
  max,
  time,
  g,
  reduced,
  placements,
  onMeasure,
}: {
  contact: CirclePerson
  max: number
  time: MotionValue<number>
  g: StageGeometry
  reduced: boolean
  placements: MotionValue<LabelPlacement[]>
  onMeasure: (rank: number, size: { width: number; height: number }) => void
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const diameter = sphereDiameter(contact.messages_total, max, g)
  const point = useTransform(time, (t) => orbitPoint(contact.rank, t, g.aspect, reduced))
  const target = useTransform(placements, (ps) => ps.find((p) => p.id === contact.rank)?.dy ?? diameter / 2 + 8)
  const smoothed = useSpring(target, { stiffness: 260, damping: 32 })
  const dy = reduced ? target : smoothed
  const x = useTransform(point, (p) => p.x * g.u)
  const py = useTransform(point, (p) => p.y * g.u)
  const y = useTransform([py, dy], ([a, b]) => (a as number) + (b as number))
  const appear = useTransform(time, (t) => (reduced ? beat(t, 0.3, 0.5) : beat(t, arrivalTime(contact.rank) + 0.35, 0.5, curves.standard)))
  useLayoutEffect(() => {
    const el = ref.current
    if (el) onMeasure(contact.rank, { width: el.offsetWidth, height: el.offsetHeight })
  }, [contact.rank, contact.label.text, onMeasure])
  return (
    <motion.div aria-hidden className="absolute top-0 left-0" style={{ x, y, opacity: appear }}>
      <span ref={ref} className="contact-label glass" data-tier="thin" data-rank={contact.rank}>
        <span className="tabular contact-label-rank">{contact.rank}</span>
        <span className="font-semibold">{contact.label.text}</span>
        <span className="tabular">{formatCount(contact.messages_total)}</span>
      </span>
    </motion.div>
  )
}

function Connections({ top, time, g, reduced }: { top: CirclePerson[]; time: MotionValue<number>; g: StageGeometry; reduced: boolean }) {
  const layout = orbitLayout(g.aspect)
  const cx = g.width / 2 + layout.cx * g.u
  const cy = g.height / 2 + layout.cy * g.u
  return (
    <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox={`0 0 ${g.width} ${g.height}`}>
      <defs>
        <linearGradient id="orbit-link" gradientUnits="userSpaceOnUse" x1={cx - g.u} y1={cy} x2={cx + g.u} y2={cy}>
          <stop offset="0" stopColor="var(--ae-accent-alt)" />
          <stop offset="1" stopColor="var(--ae-accent)" />
        </linearGradient>
      </defs>
      {top.map((c) => (
        <Link key={c.rank} rank={c.rank} time={time} g={g} cx={cx} cy={cy} reduced={reduced} />
      ))}
    </svg>
  )
}

function Link({ rank, time, g, cx, cy, reduced }: { rank: number; time: MotionValue<number>; g: StageGeometry; cx: number; cy: number; reduced: boolean }) {
  const x2 = useTransform(time, (t) => g.width / 2 + orbitPoint(rank, t, g.aspect, reduced).x * g.u)
  const y2 = useTransform(time, (t) => g.height / 2 + orbitPoint(rank, t, g.aspect, reduced).y * g.u)
  const opacity = useTransform(time, (t) => beat(t, arrivalTime(rank) + 0.4, 0.8) * 0.28)
  return <motion.line x1={cx} y1={cy} x2={x2} y2={y2} stroke="url(#orbit-link)" strokeWidth={1} style={{ opacity }} />
}

/** Phones: each person arrives in the list as their sphere arrives in orbit. */
function ContactRow({ contact, time, reduced, onSelect }: { contact: CirclePerson; time: MotionValue<number>; reduced: boolean; onSelect: (contact: CirclePerson) => void }) {
  const appear = useReveal(time, reduced ? 0.3 : arrivalTime(contact.rank) + 0.3, 0.6, reduced, { y: 8 })
  return (
    <motion.li style={appear}>
      <button
        type="button"
        className="glass"
        data-tier="thin"
        onClick={() => onSelect(contact)}
        aria-label={ariaFor(contact)}
      >
        <span className="tabular contact-label-rank">{contact.rank}</span>
        <span className="flex-1 font-semibold">{contact.label.text}</span>
        <span className="tabular">{formatCount(contact.messages_total)}</span>
      </button>
    </motion.li>
  )
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-eyebrow uppercase text-ink-muted">{label}</dt>
      <dd className="type-display mt-1 text-2xl tabular">{value}</dd>
      {note ? <dd className="mt-0.5 text-sm text-ink-muted tabular">{note}</dd> : null}
    </div>
  )
}

/**
 * Scene 4. The stage rings tilt into orbits; the top five people arrive from fifth to first and
 * circle slowly. Size encodes messages exchanged. Selecting a sphere opens a drill-down and pauses
 * the story; closing it resumes from the same moment.
 */
export function InnerCircle({ data, time, reducedMotion: reduced }: SceneProps<InnerCircleData>) {
  const g = useStageGeometry()
  const { portal } = usePlayerActions()
  const [selected, setSelected] = useState<CirclePerson | null>(null)
  const max = useMemo(() => Math.max(...data.top.map((c) => c.messages_total)), [data.top])
  // Measured label sizes (by rank) feed the per-frame collision-aware layout.
  const sizes = useRef(new Map<number, { width: number; height: number }>())
  const [onMeasure] = useState(() => (rank: number, size: { width: number; height: number }) => {
    sizes.current.set(rank, size)
  })
  const placements = useTransform(time, (t) =>
    layoutLabels(
      [...data.top]
        .sort((a, b) => a.rank - b.rank)
        .map((c) => {
          const p = orbitPoint(c.rank, t, g.aspect, reduced)
          const size = sizes.current.get(c.rank) ?? LABEL_FALLBACK
          return { id: c.rank, x: p.x * g.u, y: p.y * g.u, radius: sphereDiameter(c.messages_total, max, g) / 2, ...size }
        }),
    ),
  )
  const eyebrow = useReveal(time, 0.3, 0.8, reduced, { y: 10 })
  const caption = useReveal(time, 5.6, 0.8, reduced, { y: 0 })
  // orbitPoint gives absolute stage coordinates, so spheres are placed from the stage centre.
  const origin = toPixels(g, 0, 0)

  return (
    <div className="scene-root">
      <div className="absolute inset-x-0 top-[9cqh] flex flex-col items-center px-6 text-center">
        <motion.p className="text-eyebrow uppercase" style={eyebrow}>
          Your inner circle
        </motion.p>
        <RevealText
          time={time}
          as="h2"
          text="The five people you messaged most."
          start={0.6}
          reduced={reduced}
          className="type-display text-title mt-3 max-w-2xl"
        />
        <motion.p className="glass mt-4 rounded-full px-3.5 py-1.5 text-xs" data-tier="thin" style={caption}>
          Select a person to see more · Size shows messages exchanged, not closeness
        </motion.p>
      </div>

      {g.wide ? (
        <ol className="sr-only">
          {data.top.map((c) => (
            <li key={c.rank}>
              {c.label.text}: {formatCount(c.messages_total)} messages exchanged
            </li>
          ))}
        </ol>
      ) : (
        <ol className="contact-list" aria-label="Your top five">
          {data.top.map((c) => (
            <ContactRow key={c.rank} contact={c} time={time} reduced={reduced} onSelect={setSelected} />
          ))}
        </ol>
      )}

      <div key={`${g.width}x${g.height}`}>
        <Connections top={data.top} time={time} g={g} reduced={reduced} />
        <div className="absolute" style={{ left: origin.left, top: origin.top }}>
          {[...data.top].reverse().map((contact) => (
            <Sphere key={contact.rank} contact={contact} max={max} time={time} g={g} reduced={reduced} onSelect={setSelected} />
          ))}
          {g.wide ? (
            <div className="absolute top-0 left-0" style={{ zIndex: 400 }}>
              {data.top.map((contact) => (
                <OrbitLabel
                  key={contact.rank}
                  contact={contact}
                  max={max}
                  time={time}
                  g={g}
                  reduced={reduced}
                  placements={placements}
                  onMeasure={onMeasure}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>


      <Dialog open={selected !== null} onClose={() => setSelected(null)} title={selected?.label.text ?? ''} container={portal}>
        {selected ? (
          <div>
            <p className="text-sm text-ink-muted">
              Number {selected.rank} by messages exchanged in one-to-one chats.
            </p>
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5">
              <Fact
                label="Messages"
                value={formatCount(selected.messages_total)}
                note={
                  selected.messages_sent !== null && selected.messages_received !== null
                    ? `${formatCount(selected.messages_sent)} sent · ${formatCount(selected.messages_received)} received`
                    : 'Split not shown for this person'
                }
              />
              <Fact
                label="Share"
                value={selected.share_of_direct === null ? 'Not available' : formatPercent(selected.share_of_direct)}
                note="of your one-to-one messages"
              />
              <Fact
                label="FaceTime"
                value={countOr(selected.facetime_calls, ['call', 'calls'])}
                note={
                  selected.facetime_calls === null
                    ? 'FaceTime history is unavailable'
                    : selected.facetime_calls && selected.facetime_seconds !== null
                      ? `${formatDurationShort(selected.facetime_seconds)} in total`
                      : 'No answered FaceTime calls'
                }
              />
              <Fact
                label="Phone"
                value={countOr(selected.phone_calls, ['call', 'calls'])}
                note={
                  selected.phone_calls === null
                    ? 'Phone history is unavailable'
                    : selected.phone_calls && selected.phone_seconds !== null
                      ? `${formatDurationShort(selected.phone_seconds)} in total`
                      : 'No answered phone calls'
                }
              />
              <Fact
                label="In touch"
                value={selected.days_in_touch === null ? 'Not available' : `${formatCount(selected.days_in_touch)} days`}
                note={`of ${data.daysInYear}, about ${(selected.messages_total / (data.daysInYear / 7)).toFixed(0)} messages a week`}
              />
              <Fact
                label="Longest streak"
                value={countOr(selected.longest_streak_days, ['day', 'days'])}
                note={selected.busiest_month === null ? undefined : `Busiest month: ${monthName(selected.busiest_month)}`}
              />
            </dl>
          </div>
        ) : null}
      </Dialog>
    </div>
  )
}
