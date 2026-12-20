import { AnimatePresence, motion, type MotionValue, useTransform } from 'motion/react'
import { Clock, Eye, Video } from 'lucide-react'
import { useMemo, useState } from 'react'

import { spring } from '../../design/motion/tokens'
import {
  formatCount,
  formatDuration,
  formatDurationShort,
  formatHours,
  formatLocalDate,
  formatLocalTime,
  formatPercent,
} from '../engine/format'
import type { ContactLabel } from '../../privacy/contacts'
import type { FaceTimeSummary, SceneProps } from '../engine/types'
import { clockLayout } from '../stage/rings'
import { spiralTurns } from './facetimeMath'
import { CountUp } from './kit/CountUp'
import { toPixels, tallCopyStyle, useStageGeometry } from './kit/geometry'
import { useInteractionPause } from './kit/interaction'
import { RevealText } from './kit/RevealText'
import { beat, curves, useReveal } from './kit/timeline'

/** The longest call's person arrives as a label from the contact privacy layer, never a raw name. */
export type FaceTimeData = FaceTimeSummary & { longestWith: ContactLabel }

const SWEEP_START = 1.3
const SWEEP_LENGTH = 4.6

/** An Archimedean spiral from the outside in, starting at 12 o'clock, clockwise. */
function spiralPath(turns: number, outer: number, inner: number, steps = 720): string {
  const total = Math.max(turns, 0.001)
  const n = Math.max(2, Math.round(steps * Math.min(1, total / 6) + 60))
  let d = ''
  for (let i = 0; i <= n; i++) {
    const f = i / n
    const angle = f * total * Math.PI * 2 - Math.PI / 2
    const r = outer - (outer - inner) * f
    d += `${i ? 'L' : 'M'}${(Math.cos(angle) * r).toFixed(4)},${(Math.sin(angle) * r).toFixed(4)}`
  }
  return d
}

function ClockFace({ time, turns, reduced, radius }: { time: MotionValue<number>; turns: number; reduced: boolean; radius: number }) {
  const sweep = useTransform(time, (t) => (reduced ? 1 : beat(t, SWEEP_START, SWEEP_LENGTH, curves.inOut)))
  // SVG transform attributes rotate about the clock centre (0, 0) in the face's own units.
  const minute = useTransform(sweep, (s) => `rotate(${s * turns * 360})`)
  const hour = useTransform(sweep, (s) => `rotate(${(s * turns * 360) / 12 + 30})`)
  const ticksOpacity = useTransform(time, (t) => beat(t, reduced ? 0 : 0.5, reduced ? 0.5 : 1.2, curves.standard))
  const path = useMemo(() => spiralPath(turns, 0.9, 0.28), [turns])
  const ticks = useMemo(
    () =>
      Array.from({ length: 60 }, (_, i) => {
        const a = (i / 60) * Math.PI * 2
        const major = i % 5 === 0
        const r1 = major ? 0.94 : 0.965
        return { x1: Math.cos(a) * r1, y1: Math.sin(a) * r1, x2: Math.cos(a), y2: Math.sin(a), major }
      }),
    [],
  )
  const size = radius * 2
  return (
    <svg aria-hidden viewBox="-1.05 -1.05 2.1 2.1" width={size} height={size} className="overflow-visible">
      <defs>
        <linearGradient id="ft-spiral" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--ae-accent)" />
          <stop offset="1" stopColor="var(--ae-accent-alt)" />
        </linearGradient>
        <radialGradient id="ft-face">
          <stop offset="0" stopColor="var(--ae-accent)" stopOpacity="0.16" />
          <stop offset="0.7" stopColor="var(--ae-accent-alt)" stopOpacity="0.05" />
          <stop offset="1" stopColor="var(--ae-accent-alt)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r="1" fill="url(#ft-face)" />
      <motion.g style={{ opacity: ticksOpacity }} stroke="var(--ae-text)" strokeLinecap="round">
        {ticks.map((t, i) => (
          <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} strokeWidth={t.major ? 0.012 : 0.005} opacity={t.major ? 0.8 : 0.35} />
        ))}
      </motion.g>
      <path d={path} fill="none" stroke="var(--ae-text)" strokeOpacity="0.07" strokeWidth="0.022" />
      <motion.path
        d={path}
        fill="none"
        stroke="url(#ft-spiral)"
        strokeWidth="0.024"
        strokeLinecap="round"
        style={{ pathLength: sweep }}
      />
      <motion.line x1="0" y1="0.06" x2="0" y2="-0.5" stroke="var(--ae-text)" strokeWidth="0.03" strokeLinecap="round" transform={hour} />
      <motion.line x1="0" y1="0.1" x2="0" y2="-0.78" stroke="var(--ae-glow)" strokeWidth="0.014" strokeLinecap="round" transform={minute} />
    </svg>
  )
}

type Detail = 'calls' | 'longest' | null

/**
 * Scene 3. The stage rings settle into clock bezels. A spiral winds once for every 24 hours of
 * answered FaceTime while the hands sweep and the hours count up; then the plain-language
 * comparison, with the exact value beside it. Chips open the video/audio split and the longest call.
 */
export function FaceTimeEra({ data, time, reducedMotion: reduced }: SceneProps<FaceTimeData>) {
  const g = useStageGeometry()
  const [detail, setDetail] = useState<Detail>(null)
  const [revealed, setRevealed] = useState(false)
  useInteractionPause(detail !== null)
  const turns = spiralTurns(data.total_seconds)
  const layout = clockLayout(g.aspect)
  const center = toPixels(g, layout.cx, layout.cy)
  const faceRadius = layout.radii[0] * g.u * 0.97

  const eyebrow = useReveal(time, 0.3, 0.8, reduced, { y: 10 })
  const hero = useReveal(time, SWEEP_START, 1, reduced, { y: 20 })
  const comparison = useReveal(time, 6.3, 0.9, reduced, { y: 14 })
  const chips = useReveal(time, 7.2, 0.8, reduced, { y: 12 })
  const legend = useReveal(time, 2.2, 0.8, reduced, { y: 0 })
  const video = data.by_kind.facetime_video
  const audio = data.by_kind.facetime_audio
  const longest = data.longest_call

  const toggle = (next: Exclude<Detail, null>) => setDetail((current) => (current === next ? null : next))

  return (
    <div className="scene-root">
      <div aria-hidden className="facetime-light" style={{ left: center.left, top: center.top, width: faceRadius * 5, height: faceRadius * 5 }} />
      <div className="absolute" style={{ left: center.left - faceRadius, top: center.top - faceRadius }}>
        <ClockFace time={time} turns={turns} reduced={reduced} radius={faceRadius} />
      </div>

      <div
        className={`facetime-copy ${g.wide ? 'facetime-copy--wide' : 'facetime-copy--tall'}`}
        style={g.wide ? undefined : tallCopyStyle(g, layout.cy + layout.radii[2])}
      >
        <motion.p className="text-eyebrow uppercase" style={eyebrow}>
          Your FaceTime era
        </motion.p>
        <motion.div style={hero} className="mt-3 flex items-baseline gap-3">
          <CountUp
            time={time}
            value={data.total_seconds / 3600}
            start={SWEEP_START}
            length={SWEEP_LENGTH}
            reduced={reduced}
            format={(v) => formatHours(v * 3600)}
            className="type-display text-hero"
          />
          <span className="type-display text-title">hours</span>
        </motion.div>
        <RevealText
          time={time}
          text={`on FaceTime, across ${formatCount(data.calls)} answered calls.`}
          start={5.4}
          reduced={reduced}
          className="font-narrative text-narrative mt-2 italic"
        />
        <motion.div style={comparison} className="mt-5">
          {data.comparison ? (
            <p className="text-title type-display">
              About {data.comparison.label} {data.comparison.phrase}.
            </p>
          ) : null}
          <motion.p className="glass mt-3 inline-block rounded-full px-3 py-1 text-xs" data-tier="thin" style={legend}>
            Each turn of the spiral is 24 hours of calls
          </motion.p>
          <p className="mt-2 text-sm">
            Exactly <span className="tabular font-semibold">{formatDuration(data.total_seconds)}</span>
          </p>
        </motion.div>
        <motion.div style={chips} className="pointer-events-auto mt-6 flex flex-wrap gap-2.5">
          <button type="button" className="glass chip" data-tier="thin" aria-expanded={detail === 'calls'} onClick={() => toggle('calls')}>
            <Video size={15} aria-hidden /> Video and audio
          </button>
          <button type="button" className="glass chip" data-tier="thin" aria-expanded={detail === 'longest'} onClick={() => toggle('longest')}>
            <Clock size={15} aria-hidden /> Longest call · {formatDurationShort(longest.duration_seconds)}
          </button>
        </motion.div>
        <AnimatePresence mode="wait">
          {detail ? (
            <motion.div
              key={detail}
              className="glass pointer-events-auto mt-4 max-w-md p-5"
              data-tier="regular"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={spring.gentle}
              aria-live="polite"
            >
              {detail === 'calls' ? (
                <dl className="grid grid-cols-2 gap-4">
                  {[
                    { label: 'Video', kind: video },
                    { label: 'Audio', kind: audio },
                  ].map(({ label, kind }) => (
                    <div key={label}>
                      <dt className="text-eyebrow uppercase text-ink-muted">{label}</dt>
                      <dd className="type-display text-2xl tabular">{formatHours(kind.seconds)} h</dd>
                      <dd className="text-sm text-ink-muted tabular">
                        {formatCount(kind.calls)} calls · {formatPercent(kind.seconds / data.total_seconds, 0)} of the time
                      </dd>
                    </div>
                  ))}
                  <p className="col-span-2 text-sm text-ink-muted">
                    Plus {formatCount(data.unanswered)} FaceTime calls that were not answered, which add no time.
                  </p>
                </dl>
              ) : (
                <div>
                  <p className="type-display text-2xl tabular">{formatDuration(longest.duration_seconds)}</p>
                  <p className="mt-1 text-sm text-ink-muted">
                    Your longest answered call: an {longest.direction} {longest.kind === 'facetime_video' ? 'video' : 'audio'} call.
                  </p>
                  {revealed ? (
                    <p className="mt-3 text-sm">
                      {formatLocalDate(longest.started_local)} at {formatLocalTime(longest.started_local)}
                      {`, with ${data.longestWith.text}`}.
                    </p>
                  ) : (
                    <button type="button" className="glass chip mt-3" data-tier="thin" onClick={() => setRevealed(true)}>
                      <Eye size={15} aria-hidden /> Reveal the date and person
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  )
}
