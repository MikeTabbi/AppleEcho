import { useEffect, useState } from 'react'

import { GlassButton } from '../design/materials/GlassButton'
import { EchoMark } from '../design/motif/EchoMark'
import { fetchWrapped } from '../lib/api'
import { useDataset } from '../lib/useDataset'
import type { WrappedInput } from '../wrapped/engine/types'
import { WrappedPlayer } from '../wrapped/player/WrappedPlayer'
import { navigate } from './route'

type Load = { status: 'loading' } | { status: 'ready'; input: WrappedInput } | { status: 'error'; message: string }

/** Loads the metrics for a year, then hands them to the player. Keeps the last good year on screen
 * while another loads, so the story (and its echo stage) is not torn down by a year change. */
export function WrappedRoute({ year }: { year: number | null }) {
  const dataset = useDataset()
  const latest = dataset.status === 'ready' ? dataset.data.years.at(-1) ?? null : null
  const target = year ?? latest
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (target === null) return
    const controller = new AbortController()
    fetchWrapped(target, controller.signal).then(
      (input) => setLoad({ status: 'ready', input }),
      (error: unknown) => {
        if (controller.signal.aborted) return
        setLoad({ status: 'error', message: error instanceof Error ? error.message : String(error) })
      },
    )
    return () => controller.abort()
  }, [target, attempt])

  if (load.status === 'ready') {
    return (
      <WrappedPlayer
        input={load.input}
        onSelectYear={(y) => navigate({ name: 'wrapped', year: y }, { replace: true })}
        onExit={() => navigate({ name: 'overview' })}
      />
    )
  }

  const message = load.status === 'error' ? load.message : dataset.status === 'error' ? dataset.message : null
  return (
    <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      <EchoMark size={72} animated={!message} />
      {message ? (
        <>
          <p className="type-display text-title">Wrapped could not load</p>
          <p className="glass max-w-md rounded-2xl px-4 py-3 text-sm" data-tier="thin">
            {message}. Start the local API with <code>make dev</code>, or generate the synthetic dataset with{' '}
            <code>make synth</code>.
          </p>
          <div className="flex gap-3">
            <GlassButton variant="primary" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </GlassButton>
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
