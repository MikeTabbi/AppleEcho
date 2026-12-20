import type { Completeness, CoverageNotice, SourceCoverage, StoryPlan } from '../wrapped/engine/types'
import { CATEGORY_NAMES, COMPLETENESS_TEXT, isUsable, missingText, observedRange, STATUS_TEXT, STORY_NAMES } from './coverage'

interface CoverageDetailsProps {
  sources: readonly SourceCoverage[]
  notices: readonly CoverageNotice[]
  completeness: Completeness
  skipped?: StoryPlan['skipped']
  isSynthetic: boolean
}

/** Source by source: status, observed range (never called "complete" unless known), and gaps. */
export function CoverageDetails({ sources, notices, completeness, skipped = [], isSynthetic }: CoverageDetailsProps) {
  const userSkipped = skipped.filter((s) => s.reason !== 'user-hidden')
  return (
    <div className="space-y-5 text-sm">
      <p>
        {isSynthetic
          ? 'This recap uses synthetic data: every person and number is fictional.'
          : 'This recap reflects locally available communication history.'}{' '}
        <span className="text-ink-muted">{COMPLETENESS_TEXT[completeness]}.</span>
      </p>

      {notices.length ? (
        <ul className="space-y-2" aria-label="Coverage notices">
          {notices.map((n) => (
            <li key={n.code} data-severity={n.severity}>
              <span className="font-semibold">{n.title}</span> <span className="text-ink-muted">{n.detail}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div>
        <p className="text-eyebrow uppercase text-ink-muted">Sources</p>
        <ul className="mt-2 space-y-2">
          {sources.map((s) => (
            <li key={s.category} className="grid grid-cols-[1fr_auto] gap-x-4" data-source={s.category} data-status={s.status}>
              <span className="font-semibold">{CATEGORY_NAMES[s.category]}</span>
              <span className={isUsable(s.status) ? '' : 'text-ink-muted'}>{STATUS_TEXT[s.status]}</span>
              {isUsable(s.status) ? (
                <span className="col-span-2 text-ink-muted">
                  {[
                    observedRange(s),
                    s.record_count !== null ? `${s.record_count.toLocaleString('en-US')} records` : null,
                    s.has_records_in_year === false ? 'none in this year' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  {s.known_missing.length ? `. Not recorded: ${s.known_missing.map(missingText).join(', ')}.` : ''}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>

      {userSkipped.length ? (
        <div>
          <p className="text-eyebrow uppercase text-ink-muted">Scenes left out</p>
          <ul className="mt-2 space-y-1">
            {userSkipped.map((s) => (
              <li key={s.id}>
                <span className="font-semibold">{STORY_NAMES[s.id] ?? s.id}</span> <span className="text-ink-muted">{s.detail}.</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-xs text-ink-muted">
        An earliest and latest record do not prove that every conversation in between is on this Mac. A statistic AppleEcho
        cannot calculate is left out, never shown as zero.
      </p>
    </div>
  )
}
