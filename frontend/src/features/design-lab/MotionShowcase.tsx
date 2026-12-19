import { Play, RotateCcw } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'

import { GlassButton } from '../../design/materials/GlassButton'
import { GlassSurface } from '../../design/materials/GlassSurface'
import {
  type CubicBezier,
  duration,
  ease,
  spring,
  type SpringName,
  springUsage,
} from '../../design/motion/tokens'
import { Section } from './Section'

const springNames = Object.keys(spring) as SpringName[]
const storyDurations = Object.entries(duration).filter(([name]) => name !== 'ambient')
const longest = Math.max(...storyDurations.map(([, seconds]) => seconds))

export function MotionShowcase() {
  const [played, setPlayed] = useState(false)
  return (
    <Section
      id="motion"
      eyebrow="Motion"
      title="Movement that means something"
      intro="Springs for anything that answers you; curves for anything that tells the story. Play the presets side by side. With reduced motion on, they jump straight to the end."
    >
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <GlassSurface className="p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4">
            <p className="text-eyebrow uppercase text-ink-muted">Spring presets</p>
            <GlassButton
              icon={played ? <RotateCcw size={16} /> : <Play size={16} />}
              onClick={() => setPlayed((value) => !value)}
            >
              {played ? 'Reset' : 'Play'}
            </GlassButton>
          </div>
          <ul className="mt-6 space-y-5">
            {springNames.map((name) => (
              <li key={name}>
                <div className="flex justify-between gap-4 text-sm">
                  <span className="font-semibold">{name}</span>
                  <span className="text-right text-ink-muted">{springUsage[name]}</span>
                </div>
                <div className="spring-track relative mt-2">
                  <div className="absolute inset-y-0 right-5 left-0">
                    <motion.div
                      className="h-full w-full"
                      initial={false}
                      animate={{ x: played ? '100%' : '0%' }}
                      transition={spring[name]}
                    >
                      <span className="spring-orb block size-5 rounded-full" />
                    </motion.div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </GlassSurface>

        <GlassSurface className="p-6 sm:p-8">
          <p className="text-eyebrow uppercase text-ink-muted">Curves</p>
          <ul className="mt-6 grid grid-cols-2 gap-5">
            {Object.entries(ease).map(([name, curve]) => (
              <li key={name} className="flex items-center gap-3">
                <CurveGlyph curve={curve} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{name}</p>
                  <p className="tabular truncate text-xs text-ink-muted">{curve.join(', ')}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-8 text-eyebrow uppercase text-ink-muted">Durations</p>
          <ul className="mt-4 space-y-2">
            {storyDurations.map(([name, seconds]) => (
              <li key={name} className="grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-3 text-xs">
                <span className="font-semibold">{name}</span>
                <span className="h-1.5 rounded-full bg-accent/70" style={{ width: `${(seconds / longest) * 100}%` }} />
                <span className="tabular text-right text-ink-muted">{Math.round(seconds * 1000)}ms</span>
              </li>
            ))}
          </ul>
        </GlassSurface>
      </div>
    </Section>
  )
}

function CurveGlyph({ curve: [x1, y1, x2, y2] }: { curve: CubicBezier }) {
  const point = (x: number, y: number) => `${4 + x * 40} ${44 - y * 40}`
  return (
    <svg viewBox="0 0 48 48" className="size-12 shrink-0 overflow-visible" aria-hidden>
      <rect x="4" y="4" width="40" height="40" rx="6" fill="none" stroke="currentColor" strokeOpacity="0.15" />
      <path
        d={`M ${point(0, 0)} C ${point(x1, y1)}, ${point(x2, y2)}, ${point(1, 1)}`}
        fill="none"
        stroke="var(--ae-accent)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  )
}
