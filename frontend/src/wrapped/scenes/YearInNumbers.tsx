import { motion, type MotionValue } from 'motion/react'
import { Home, RotateCcw, Share } from 'lucide-react'
import { type ReactNode, useState } from 'react'

import { GlassButton } from '../../design/materials/GlassButton'
import { SegmentedControl } from '../../design/materials/SegmentedControl'
import { EchoMark } from '../../design/motif/EchoMark'
import {
  formatCount,
  formatDurationShort,
  formatHour,
  formatHours,
  formatLocalDate,
} from '../engine/format'
import type { ContactDisplayMode, ContactLabel } from '../../privacy/contacts'
import type { SceneProps } from '../engine/types'
import { usePlayerActions } from './kit/actions'
import { CountUp } from './kit/CountUp'
import { Dialog } from './kit/Dialog'
import { useStageGeometry } from './kit/geometry'
import { RevealText } from './kit/RevealText'
import { useReveal } from './kit/timeline'
import { YearPicker } from './kit/YearPicker'

export interface YearInNumbersData {
  year: number
  isSynthetic: boolean
  messages: { total: number; sent: number; received: number }
  facetime: { seconds: number; calls: number; longestSeconds: number } | null
  /** People arrive as labels (src/privacy/contacts.ts): `label` follows the user's display
   * preference; `everyMode` lets the export preview choose its own, anonymous by default. */
  topContact: { label: ContactLabel; everyMode: Record<ContactDisplayMode, ContactLabel>; messages: number } | null
  streak: {
    days: number
    label: ContactLabel
    everyMode: Record<ContactDisplayMode, ContactLabel>
    start: string | null
    end: string | null
  } | null
  peakHour: number | null
  archetype: string | null
}

type ExportPeople = 'none' | 'anonymous' | 'initials' | 'first'

export const CLOSING_LINE = 'Every connection leaves an echo.'

function Line({ time, start, reduced, children }: { time: MotionValue<number>; start: number; reduced: boolean; children: ReactNode }) {
  const style = useReveal(time, start, 0.9, reduced, { y: 22 })
  return (
    <motion.div className="summary-line" style={style}>
      {children}
    </motion.div>
  )
}

/**
 * Scene 6. The year's highlights in an editorial layout: one dominant number, then a column of
 * typographic lines divided by hairlines. The echo folds back to its original mark (the stage's
 * `fold` pose), and the story closes with one sentence and the ways to go on.
 */
export function YearInNumbers({ data, time, reducedMotion: reduced }: SceneProps<YearInNumbersData>) {
  const g = useStageGeometry()
  const { replay, overview, portal } = usePlayerActions()
  const [exportOpen, setExportOpen] = useState(false)
  const header = useReveal(time, 0.3, 0.9, reduced, { y: 14 })
  const hero = useReveal(time, 0.8, 1.1, reduced, { y: 30 })
  const closing = useReveal(time, 4.6, 1.2, reduced, { y: 16 })
  const actions = useReveal(time, 5.4, 0.8, reduced, { y: 12 })
  // Lines arrive one after another, in the order they appear.
  const starts = [1.62, 1.94, 2.26, 2.58]
  let slot = 0
  const at = () => starts[slot++] ?? 2.9

  return (
    <div className="scene-root">
      <div className={`summary ${g.wide ? 'summary--wide' : 'summary--tall'}`}>
        <motion.header style={header}>
          <p className="text-eyebrow uppercase">Your year in numbers</p>
          <h2 className="type-display text-title mt-2">
            <span className="tabular">{data.year}</span>, in echoes.
          </h2>
        </motion.header>

        <div className="summary-grid">
          <motion.div className="summary-hero" style={hero}>
            <CountUp time={time} value={data.messages.total} start={0.9} length={1.8} reduced={reduced} format={formatCount} className="type-display summary-hero-number" />
            <p className="type-display text-2xl">messages exchanged</p>
            <p className="mt-1 text-sm tabular">
              {formatCount(data.messages.sent)} sent · {formatCount(data.messages.received)} received
            </p>
          </motion.div>

          <div className="summary-lines">
            {data.facetime ? (
              <Line time={time} start={at()} reduced={reduced}>
                <span className="summary-figure tabular">{formatHours(data.facetime.seconds)} h</span>
                <span className="summary-caption">
                  on FaceTime · {formatCount(data.facetime.calls)} calls · longest {formatDurationShort(data.facetime.longestSeconds)}
                </span>
              </Line>
            ) : null}
            {data.streak ? (
              <Line time={time} start={at()} reduced={reduced}>
                <span className="summary-figure tabular">{formatCount(data.streak.days)} days</span>
                <span className="summary-caption">
                  your longest streak, with {data.streak.label.text}
                  {data.streak.start ? `, from ${formatLocalDate(data.streak.start)}` : ''}
                </span>
              </Line>
            ) : null}
            {data.topContact ? (
              <Line time={time} start={at()} reduced={reduced}>
                <span className="summary-figure">{data.topContact.label.text}</span>
                <span className="summary-caption tabular">most messages exchanged · {formatCount(data.topContact.messages)}</span>
              </Line>
            ) : null}
            {data.peakHour !== null ? (
              <Line time={time} start={at()} reduced={reduced}>
                <span className="summary-figure">{formatHour(data.peakHour)}</span>
                <span className="summary-caption">
                  your busiest hour{data.archetype ? ` · ${data.archetype}` : ''}
                </span>
              </Line>
            ) : null}
          </div>
        </div>

        <motion.div className="summary-footer" style={closing}>
          <RevealText time={time} text={CLOSING_LINE} start={4.6} each={0.12} reduced={reduced} className="font-narrative summary-closing italic" />
        </motion.div>
        <motion.div className="summary-actions pointer-events-auto mt-6 flex flex-wrap items-center gap-3" style={actions}>
          <GlassButton variant="primary" icon={<RotateCcw size={16} />} onClick={replay}>
            Replay
          </GlassButton>
          <GlassButton icon={<Share size={16} />} onClick={() => setExportOpen(true)}>
            Export preview
          </GlassButton>
          <GlassButton icon={<Home size={16} />} onClick={overview}>
            Overview
          </GlassButton>
          <YearPicker year={data.year} />
        </motion.div>
      </div>

      <Dialog open={exportOpen} onClose={() => setExportOpen(false)} title="Export preview" container={portal} className="max-w-2xl">
        <ExportPreview data={data} />
      </Dialog>
    </div>
  )
}

/**
 * A preview of the 9:16 summary composition with the export privacy defaults applied. Saving
 * images is Phase 6: nothing here writes a file or shares anything.
 */
function ExportPreview({ data }: { data: YearInNumbersData }) {
  // Sharing previews default to anonymous; "No people" leaves only aggregate numbers.
  const [people, setPeople] = useState<ExportPeople>('anonymous')
  const person = (everyMode: Record<ContactDisplayMode, ContactLabel>) => everyMode[people === 'none' ? 'anonymous' : people].text
  return (
    <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
      <div className="export-card" aria-label="Preview of the vertical summary image">
        <EchoMark size={34} />
        <p className="text-eyebrow mt-4 uppercase">AppleEcho Wrapped</p>
        <p className="type-display mt-1 text-3xl tabular">{data.year}</p>
        <p className="type-display mt-6 text-4xl tabular">{formatCount(data.messages.total)}</p>
        <p className="text-xs">messages exchanged</p>
        {data.facetime ? (
          <p className="mt-4 text-sm tabular">
            <span className="font-semibold">{formatHours(data.facetime.seconds)} h</span> on FaceTime
          </p>
        ) : null}
        {data.streak ? (
          <p className="mt-1 text-sm tabular">
            <span className="font-semibold">{formatCount(data.streak.days)} days</span> streak
            {people === 'none' ? '' : ` with ${person(data.streak.everyMode)}`}
          </p>
        ) : null}
        {data.topContact && people !== 'none' ? (
          <p className="mt-1 text-sm" data-export-person>
            Most messages: <span className="font-semibold">{person(data.topContact.everyMode)}</span>
          </p>
        ) : null}
        {data.archetype ? <p className="mt-1 text-sm">{data.archetype}</p> : null}
        <p className="font-narrative mt-auto text-base italic">{CLOSING_LINE}</p>
        {data.isSynthetic ? <p className="mt-2 text-[0.6rem] uppercase tracking-widest">Synthetic data</p> : null}
      </div>
      <div className="text-sm">
        <p className="font-semibold">This is a preview only.</p>
        <p className="mt-1 text-ink-muted">
          Saving images (9:16, 1:1 and 16:9) arrives in Phase 6. Nothing is saved, uploaded or shared from here.
        </p>
        <p className="mt-4 font-semibold">Privacy defaults</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-muted">
          <li>People appear as “Contact A, B” unless you choose otherwise. Anonymous letters match the rest of this recap.</li>
          <li>People you hid in Privacy settings stay hidden in every option.</li>
          <li>Phone numbers, email addresses and message text are never included.</li>
          <li>Statistics are shown exactly as calculated.</li>
        </ul>
        <div className="mt-4">
          <SegmentedControl
            label="People in the image"
            value={people}
            options={[
              { value: 'none', label: 'No people' },
              { value: 'anonymous', label: 'Anonymous' },
              { value: 'initials', label: 'Initials' },
              { value: 'first', label: 'First names' },
            ]}
            onChange={setPeople}
          />
        </div>
      </div>
    </div>
  )
}
