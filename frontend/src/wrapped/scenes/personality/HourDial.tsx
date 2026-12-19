import { motion, type MotionValue, useTransform } from 'motion/react'

import { formatCount, formatHour } from '../../engine/format'
import { beat, curves } from '../kit/timeline'

interface HourDialProps {
  byHour: readonly number[]
  peakHour: number
  time: MotionValue<number>
  start: number
  reduced: boolean
  size: number
  /** Hours to emphasise (the Night Owl's 22:00–04:59). */
  highlight?: readonly number[]
  label?: string
}

function Bar({ hour, value, max, time, start, reduced, highlight, peak }: { hour: number; value: number; max: number; time: MotionValue<number>; start: number; reduced: boolean; highlight: boolean; peak: boolean }) {
  const grow = useTransform(time, (t) => (reduced ? 1 : beat(t, start + hour * 0.035, 0.7, curves.enter)))
  const angle = (hour / 24) * 360
  const inner = 0.42
  const length = 0.08 + 0.5 * (value / max)
  const y2 = useTransform(grow, (g) => -(inner + length * g))
  return (
    <motion.line
      x1={0}
      y1={-inner}
      x2={0}
      y2={y2}
      transform={`rotate(${angle})`}
      stroke={peak ? 'var(--ae-glow)' : highlight ? 'var(--ae-accent-alt)' : 'var(--ae-accent)'}
      strokeWidth={peak ? 0.07 : 0.05}
      strokeLinecap="round"
      opacity={peak || highlight ? 1 : 0.72}
    />
  )
}

/** Activity by local hour as a 24-hour dial: midnight at the top, noon at the bottom. */
export function HourDial({ byHour, peakHour, time, start, reduced, size, highlight = [], label }: HourDialProps) {
  const max = Math.max(1, ...byHour)
  const total = byHour.reduce((a, b) => a + b, 0)
  const description =
    label ??
    `Activity by hour: busiest at ${formatHour(peakHour)} with ${formatCount(byHour[peakHour] ?? 0)} of ${formatCount(total)} messages and calls.`
  return (
    <svg role="img" aria-label={description} viewBox="-1.1 -1.1 2.2 2.2" width={size} height={size}>
      <circle r="0.4" fill="none" stroke="var(--ae-text)" strokeOpacity="0.18" strokeWidth="0.008" />
      {byHour.map((value, hour) => (
        <Bar key={hour} hour={hour} value={value} max={max} time={time} start={start} reduced={reduced} highlight={highlight.includes(hour)} peak={hour === peakHour} />
      ))}
      {[0, 6, 12, 18].map((h) => {
        const a = (h / 24) * Math.PI * 2 - Math.PI / 2
        return (
          <text key={h} x={Math.cos(a) * 0.27} y={Math.sin(a) * 0.27 + 0.035} textAnchor="middle" fontSize="0.1" fill="var(--ae-text)" className="tabular">
            {h === 0 ? '12a' : h === 12 ? '12p' : h < 12 ? `${h}a` : `${h - 12}p`}
          </text>
        )
      })}
    </svg>
  )
}
