import { motion, type MotionValue, useTransform } from 'motion/react'

import type { PlannedScene } from '../engine/types'

interface ProgressProps {
  scenes: readonly PlannedScene[]
  index: number
  time: MotionValue<number>
  onSelect: (index: number) => void
}

function Fill({ time, duration }: { time: MotionValue<number>; duration: number }) {
  const scaleX = useTransform(time, (t) => Math.min(1, Math.max(0, t / duration)))
  return <motion.span className="progress-fill" style={{ scaleX }} />
}

/** One segment per scene. Each is a button; the current one fills with elapsed time. */
export function Progress({ scenes, index, time, onSelect }: ProgressProps) {
  return (
    <nav aria-label="Story progress" className="progress">
      <ol className="flex w-full gap-1.5">
        {scenes.map((scene, i) => {
          const title = scene.definition.title(scene.data as never)
          return (
            <li key={scene.definition.id} className="flex-1">
              <button
                type="button"
                className="progress-segment"
                aria-label={`Scene ${i + 1} of ${scenes.length}: ${title}`}
                aria-current={i === index ? 'step' : undefined}
                title={title}
                onClick={() => onSelect(i)}
              >
                <span className="progress-track">
                  {i < index ? <span className="progress-fill progress-fill--done" /> : null}
                  {i === index ? <Fill time={time} duration={scene.duration} /> : null}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
