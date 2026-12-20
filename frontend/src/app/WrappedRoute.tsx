import { useEffect, useState } from 'react'

import { GlassButton } from '../design/materials/GlassButton'
import { EchoMark } from '../design/motif/EchoMark'
import { useDataStatus } from '../data/status'
import { ApiError, fetchWrapped } from '../lib/api'
import { useDataset } from '../lib/useDataset'
import { usePreferences } from '../preferences/preferences'
import type { WrappedInput } from '../wrapped/engine/types'
import { WrappedPlayer } from '../wrapped/player/WrappedPlayer'
import { navigate } from './route'

type Load =
  | { status: 'loading' }
  | { status: 'ready'; input: WrappedInput; generation: string }
  | { status: 'error'; message: string; sessionExpired: boolean }

/** Loads the metrics for a year, then hands them to the player. Keeps the last good year on screen
 * while another loads, so the story (and its echo stage) is not torn down by a year change.
 * Results are keyed by the data generation: after a mode, consent or rule change the year is
 * fetched again, and the previous generation's story is never kept on screen. */
export function WrappedRoute({ year }: { year: number | null }) {
  const dataset = useDataset()
  const { generation, state } = useDataStatus()
  // No records may be read in this mode (for example real mode before Phase 3): ask for nothing.
  const blocked = state.status === 'ready' && !state.data.records_available
  const { contactDisplay, shortcuts } = usePreferences()
  const latest = dataset.status === 'ready' ? dataset.data.years.at(-1) ?? null : null
  const target = year ?? latest
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (target === null || generation === null || blocked) return
    const controller = new AbortController()
    fetchWrapped(target, controller.signal).then(
      (input) => setLoad({ status: 'ready', input, generation }),
      (error: unknown) => {
        if (controller.signal.aborted) return
        setLoad({
          status: 'error',
          message: error instanceof Error ? error.message : String(error),
          sessionExpired: error instanceof ApiError && error.sessionExpired,
        })
      },
    )
    return () => controller.abort()
  }, [target, attempt, generation, blocked])

  if (!blocked && load.status === 'ready' && load.generation === generation) {
    return (
      <WrappedPlayer
        input={load.input}
        contactDisplay={contactDisplay}
        shortcuts={shortcuts}
        onSelectYear={(y) => navigate({ name: 'wrapped', year: y }, { replace: true })}
        onExit={() => navigate({ name: 'overview' })}
      />
    )
  }

  const message =
    blocked && dataset.status === 'error'
      ? dataset.message
      : load.status === 'error'
        ? load.message
        : dataset.status === 'error'
          ? dataset.message
          : null
  const sessionExpired = load.status === 'error' && load.sessionExpired
  return (
    <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      <EchoMark size={72} animated={!message} />
      {message ? (
        <>
          <p className="type-display text-title">Wrapped could not load</p>
          <p className="glass max-w-md rounded-2xl px-4 py-3 text-sm" data-tier="thin" role="alert">
            {message.replace(/\.$/, '')}.
          </p>
          <div className="flex gap-3">
            {sessionExpired ? (
              <GlassButton variant="primary" onClick={() => window.location.reload()}>
                Reload
              </GlassButton>
            ) : (
              <GlassButton variant="primary" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </GlassButton>
            )}
            <GlassButton onClick={() => navigate({ name: 'settings' })}>Data &amp; privacy</GlassButton>
            <GlassButton onClick={() => navigate({ name: 'overview' })}>Overview</GlassButton>
          </div>
        </>
      ) : (
        <p className="text-sm" role="status">
          Preparing your year…
        </p>
      )}
    </div>
  )
}
