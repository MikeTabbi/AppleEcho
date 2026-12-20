import { motion, useTransform } from 'motion/react'
import { ArrowRight, Info } from 'lucide-react'
import { useState } from 'react'

import { headlineNotice } from '../../data/coverage'
import { CoverageDetails } from '../../data/CoverageDetails'
import { GlassButton } from '../../design/materials/GlassButton'
import type { Completeness, CoverageNotice, SceneProps, SourceCoverage } from '../engine/types'
import { usePlayerActions } from './kit/actions'
import { Dialog } from './kit/Dialog'
import { RevealText } from './kit/RevealText'
import { beat, curves, useReveal } from './kit/timeline'
import { YearPicker } from './kit/YearPicker'

export interface EchoBeginsData {
  year: number
  isSynthetic: boolean
  notices: CoverageNotice[]
  sources: SourceCoverage[]
  completeness: Completeness
}

export const OPENING_LINE = 'Every conversation. Every connection. Your year, reflected.'

function YearDigit({ char, index, time, reduced }: { char: string; index: number; time: SceneProps<EchoBeginsData>['time']; reduced: boolean }) {
  const start = 1.7 + index * 0.16
  const p = useTransform(time, (t) => (reduced ? beat(t, 1.2, 0.5, curves.standard) : beat(t, start, 1.5, curves.enter)))
  const y = useTransform(p, (v) => (reduced ? 0 : (1 - v) * 70))
  const rotateX = useTransform(p, (v) => (reduced ? 0 : (1 - v) * -55))
  const opacity = useTransform(p, (v) => Math.min(1, v * 1.6))
  return (
    <motion.span className="inline-block" style={{ y, rotateX, opacity, transformPerspective: 700 }}>
      {char}
    </motion.span>
  )
}

/**
 * Scene 1, the threshold. Light rises, the echo object assembles (the persistent stage), the year
 * arrives digit by digit, the opening line rises, then a glass Begin button.
 */
export function EchoBegins({ data, time, reducedMotion: reduced }: SceneProps<EchoBeginsData>) {
  const { begin, portal, skipped } = usePlayerActions()
  const [aboutOpen, setAboutOpen] = useState(false)
  const notice = headlineNotice(data.notices)
  const veil = useTransform(time, (t) => 1 - beat(t, 0, reduced ? 0.4 : 1.6, curves.inOut))
  const eyebrow = useReveal(time, 1.0, 0.9, reduced, { y: 12 })
  const glowScale = useTransform(time, (t) => (reduced ? 1 : 0.6 + 0.4 * beat(t, 0.4, 3, curves.enter)))
  const glowOpacity = useTransform(time, (t) => beat(t, 0.4, 2.4, curves.standard))
  const actions = useReveal(time, 4.7, 0.9, reduced, { y: 18 })
  const badge = useReveal(time, 5.2, 0.6, reduced, { y: 0 })

  return (
    <div className="scene-root">
      {/* A soft scrim so the year stays legible over the brightest part of the object. */}
      <motion.div
        aria-hidden
        className="opening-glow"
        style={{ scale: glowScale, opacity: glowOpacity }}
      />
      <div className="relative flex h-full flex-col items-center justify-end px-6 pb-[13cqh] text-center sm:pb-[12cqh]">
        <motion.p className="text-eyebrow uppercase" style={eyebrow}>
          AppleEcho Wrapped
        </motion.p>
        <h1 className="type-display text-hero tabular mt-3 select-none" aria-label={`Your ${data.year}`}>
          <span aria-hidden className="inline-flex">
            {String(data.year)
              .split('')
              .map((char, i) => (
                <YearDigit key={`${char}-${i}`} char={char} index={i} time={time} reduced={reduced} />
              ))}
          </span>
        </h1>
        <RevealText
          time={time}
          text={OPENING_LINE}
          start={3.1}
          each={0.11}
          reduced={reduced}
          className="font-narrative text-narrative mt-5 max-w-3xl italic"
        />
        <motion.div className="pointer-events-auto mt-9 flex flex-col items-center gap-4 sm:flex-row" style={actions}>
          <GlassButton variant="primary" size="lg" onClick={begin} icon={<ArrowRight size={18} />} autoFocus>
            Begin
          </GlassButton>
          <YearPicker year={data.year} />
        </motion.div>
        {data.isSynthetic ? (
          <motion.p className="glass mt-6 rounded-full px-3 py-1 text-xs" data-tier="thin" style={badge}>
            Synthetic data · every person and number here is fictional
          </motion.p>
        ) : null}
        {/* One concise notice, never a wall of caveats; the rest is one tap away. */}
        <motion.div className="pointer-events-auto mt-3 flex flex-wrap items-center justify-center gap-2" style={badge}>
          {notice ? (
            <p className="glass rounded-full px-3 py-1 text-xs" data-tier="thin" data-notice={notice.code}>
              {notice.title}
            </p>
          ) : null}
          <button type="button" className="glass chip" data-tier="thin" onClick={() => setAboutOpen(true)}>
            <Info size={14} aria-hidden /> About this recap
          </button>
        </motion.div>
      </div>
      <motion.div aria-hidden className="absolute inset-0 bg-canvas-deep" style={{ opacity: veil }} />
      <Dialog open={aboutOpen} onClose={() => setAboutOpen(false)} title="About this recap" container={portal} className="max-w-xl" scroll>
        <CoverageDetails
          sources={data.sources}
          notices={data.notices}
          completeness={data.completeness}
          skipped={skipped}
          isSynthetic={data.isSynthetic}
        />
      </Dialog>
    </div>
  )
}
