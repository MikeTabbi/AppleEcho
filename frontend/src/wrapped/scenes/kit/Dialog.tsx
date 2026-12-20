import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

import { GlassIconButton } from '../../../design/materials/GlassButton'
import { spring } from '../../../design/motion/tokens'
import { layers } from '../../../design/tokens/layers'
import { useInteractionPause } from './interaction'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** Rendered into this element (the player root), so it stays inside full screen. */
  container?: Element | null
  className?: string
  /** Long titles (settings, explanations) use a smaller heading. */
  compact?: boolean
  /** Long content scrolls inside the panel body, so the glass edge and title stay put. */
  scroll?: boolean
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * A glass drill-down. Opening it pauses the story (reason `overlay`); closing it resumes at the
 * same position. Focus moves in on open, is trapped while open, and returns to the opener on close.
 * Escape closes it without leaving the story.
 */
export function Dialog({ open, onClose, title, children, container, className = '', compact = false, scroll = false }: DialogProps) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const opener = useRef<Element | null>(null)
  useInteractionPause(open, 'overlay')

  useEffect(() => {
    if (!open) return
    opener.current = document.activeElement
    const frame = requestAnimationFrame(() => {
      panel.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus()
    })
    return () => {
      cancelAnimationFrame(frame)
      if (opener.current instanceof HTMLElement) opener.current.focus()
    }
  }, [open])

  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation() // the player's shortcuts stay off while a dialog is open
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key !== 'Tab' || !panel.current) return
    const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE))
    const first = items[0]
    const last = items[items.length - 1]
    if (!first || !last) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const target = container ?? (typeof document !== 'undefined' ? document.body : null)
  if (!target) return null
  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="dialog"
          className="fixed inset-0 flex items-end justify-center p-4 sm:items-center"
          style={{ zIndex: layers.overlay }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onKeyDown={onKeyDown}
        >
          <button
            type="button"
            aria-label="Close details"
            tabIndex={-1}
            className={`absolute inset-0 cursor-default ${scroll ? 'bg-canvas-deep/75' : 'bg-canvas-deep/55'}`}
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className={`glass dialog-panel relative w-full p-6 sm:p-7 ${className.includes('max-w-') ? '' : 'max-w-md'} ${className}`}
            data-tier="regular"
            initial={{ y: 24, scale: 0.97 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 12, scale: 0.98 }}
            transition={spring.gentle}
          >
            <div className="flex items-start justify-between gap-4">
              <h2 id={titleId} className={`type-display ${compact ? 'text-2xl' : 'text-title'}`}>
                {title}
              </h2>
              <GlassIconButton label="Close" icon={<X size={18} />} onClick={onClose} />
            </div>
            <div className={scroll ? 'dialog-scroll mt-5' : 'mt-5'}>{children}</div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    target,
  )
}
