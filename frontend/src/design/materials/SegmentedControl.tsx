import { motion } from 'motion/react'
import { type ReactNode, useId } from 'react'

import { spring } from '../motion/tokens'

interface SegmentedControlProps<T extends string> {
  /** Accessible name for the group. */
  label: string
  value: T
  options: readonly { value: T; label: ReactNode }[]
  onChange: (value: T) => void
}

/**
 * A glass segmented control built on native radio buttons, so arrow keys and screen readers work
 * without extra code. The selection pill glides between options (a shared-element transition).
 */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: SegmentedControlProps<T>) {
  const group = useId()
  return (
    <fieldset className="glass segmented" data-tier="thin">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => {
        const checked = option.value === value
        return (
          <label key={option.value} className="segmented-option">
            <input
              type="radio"
              className="peer sr-only"
              name={group}
              value={option.value}
              checked={checked}
              onChange={() => onChange(option.value)}
            />
            {checked ? (
              <motion.span
                layoutId={`${group}-pill`}
                className="segmented-pill"
                transition={spring.snappy}
                aria-hidden
              />
            ) : null}
            <span className="segmented-label">{option.label}</span>
          </label>
        )
      })}
    </fieldset>
  )
}
