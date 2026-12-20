import { motion } from 'motion/react'
import { ListChecks } from 'lucide-react'
import { useState } from 'react'

import { formatHour } from '../../engine/format'
import type { ArchetypeCandidate, SceneProps } from '../../engine/types'
import { emblemLayout } from '../../stage/rings'
import { usePlayerActions } from '../kit/actions'
import { Dialog } from '../kit/Dialog'
import { toPixels, tallCopyStyle, useStageGeometry } from '../kit/geometry'
import { RevealText } from '../kit/RevealText'
import { useReveal } from '../kit/timeline'
import { ARCHETYPE_LINES, DISCLAIMER, formatArchetypeValue, strengthPhrase } from './copy'
import { ENVIRONMENTS, type EnvironmentContext } from './environments'
import { HourDial } from './HourDial'

export interface PersonalityData {
  winner: ArchetypeCandidate
  runnersUp: ArchetypeCandidate[]
  candidates: ArchetypeCandidate[]
  textAnalyticsEnabled: boolean
  context: EnvironmentContext
}

const STATUS_TEXT: Record<ArchetypeCandidate['status'], string> = {
  eligible: 'Met',
  below_threshold: 'Not met',
  needs_text_consent: 'Needs text analytics (off)',
  missing_metric: 'Not available',
}

/**
 * Scene 5. The archetype's own environment forms inside the stage rings; the label, the rule and
 * the real value explain why it was chosen. The disclaimer is always on screen.
 */
export function Personality({ data, time, reducedMotion: reduced, seed }: SceneProps<PersonalityData>) {
  const g = useStageGeometry()
  const { portal } = usePlayerActions()
  const [rulesOpen, setRulesOpen] = useState(false)
  const layout = emblemLayout(g.aspect)
  const center = toPixels(g, layout.cx, layout.cy)
  const radius = layout.radius * g.u
  const Environment = ENVIRONMENTS[data.winner.id]
  const { winner } = data

  const eyebrow = useReveal(time, 0.4, 0.8, reduced, { y: 10 })
  const rule = useReveal(time, 3.4, 0.9, reduced, { y: 16 })
  const dial = useReveal(time, 4.4, 0.9, reduced, { y: 12 })
  const disclaimer = useReveal(time, 0.8, 0.8, reduced, { y: 0 })

  return (
    <div className="scene-root">
      <div aria-hidden className="absolute isolate" style={{ left: center.left, top: center.top }}>
        <Environment time={time} reduced={reduced} radius={radius} seed={seed} context={data.context} />
      </div>

      <div
        className={`personality-copy ${g.wide ? 'personality-copy--wide' : 'personality-copy--tall'}`}
        style={g.wide ? undefined : tallCopyStyle(g, layout.cy + layout.radius * 1.08)}
      >
        <motion.p className="text-eyebrow uppercase" style={eyebrow}>
          Your communication personality
        </motion.p>
        <RevealText time={time} as="h2" text={winner.name} start={1.0} each={0.16} reduced={reduced} className="type-display text-display mt-3" />
        <RevealText time={time} text={ARCHETYPE_LINES[winner.id]} start={2.0} reduced={reduced} className="font-narrative text-narrative mt-3 italic" />
        {/* Read with the label, and above the fold on every screen size. */}
        <motion.p className="glass mt-4 rounded-full px-3 py-1 text-xs" data-tier="thin" style={disclaimer}>
          {DISCLAIMER}
        </motion.p>

        <motion.div className="glass mt-6 max-w-lg p-5" data-tier="regular" style={rule}>
          <p className="text-eyebrow uppercase text-ink-muted">Why this label</p>
          <p className="mt-2 text-sm">{winner.rule}</p>
          {winner.value !== null ? (
            <p className="mt-3">
              <span className="text-ink-muted">Your year: </span>
              <span className="type-display text-xl tabular">{formatArchetypeValue(winner, winner.value)}</span>
              <span className="text-ink-muted">, {strengthPhrase(winner)}</span>
            </p>
          ) : null}
          {data.runnersUp.length ? (
            <p className="mt-2 text-sm text-ink-muted">
              Also qualified:{' '}
              {data.runnersUp
                .map((c) => `${c.name} (${c.value !== null ? formatArchetypeValue(c, c.value) : ''}, ${strengthPhrase(c)})`)
                .join('; ')}
            </p>
          ) : null}
          <button type="button" className="glass chip pointer-events-auto mt-4" data-tier="thin" onClick={() => setRulesOpen(true)}>
            <ListChecks size={15} aria-hidden /> See every rule
          </button>
        </motion.div>

        {data.context.byHour && data.context.peakHour !== null ? (
        <motion.div className="mt-5 flex items-center gap-4" style={dial}>
          <HourDial
            byHour={data.context.byHour}
            peakHour={data.context.peakHour}
            time={time}
            start={4.5}
            reduced={reduced}
            size={g.wide ? 112 : 92}
          />
          <p className="text-sm">
            Busiest hour: <span className="font-semibold">{formatHour(data.context.peakHour)}</span>
            <br />
            <span>Messages and calls by hour of the day</span>
          </p>
        </motion.div>
        ) : null}
      </div>


      <Dialog open={rulesOpen} onClose={() => setRulesOpen(false)} title="Every rule" container={portal} className="max-w-xl">
        <p className="text-sm text-ink-muted">
          Each label has one counting rule. The strongest rule you met wins; ties go to the order below.
          {data.textAnalyticsEnabled ? '' : ' Rules that read message text are off, because text analytics is off.'}
        </p>
        <ul className="mt-4 space-y-3">
          {data.candidates.map((c) => (
            <li key={c.id} className="grid grid-cols-[1fr_auto] gap-x-4 text-sm">
              <span className="font-semibold">{c.name}</span>
              <span className={c.id === winner.id ? 'font-semibold' : 'text-ink-muted'}>{c.id === winner.id ? 'Chosen' : STATUS_TEXT[c.status]}</span>
              <span className="col-span-2 text-ink-muted">
                {c.rule}
                {c.value !== null ? ` You: ${formatArchetypeValue(c, c.value)}.` : ''}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-ink-muted">{DISCLAIMER}</p>
      </Dialog>
    </div>
  )
}
