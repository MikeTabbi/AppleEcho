import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { GlassButton, GlassIconButton } from './GlassButton'
import { SegmentedControl } from './SegmentedControl'

describe('GlassButton', () => {
  it('is a real button, named by its text and operable from the keyboard', async () => {
    const onClick = vi.fn()
    render(<GlassButton onClick={onClick}>Begin</GlassButton>)
    const button = screen.getByRole('button', { name: 'Begin' })
    expect(button).toHaveAttribute('type', 'button')
    button.focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard(' ')
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it('moves its specular highlight to the pointer', () => {
    render(<GlassButton>Replay</GlassButton>)
    const button = screen.getByRole('button', { name: 'Replay' })
    fireEvent.pointerMove(button, { clientX: 12, clientY: 7 })
    expect(button.style.getPropertyValue('--px')).toBe('12px')
    expect(button.style.getPropertyValue('--py')).toBe('7px')
  })
})

describe('GlassIconButton', () => {
  it('is named by its label, which is also its tooltip', () => {
    render(<GlassIconButton label="Next scene" icon={<svg />} />)
    expect(screen.getByRole('button', { name: 'Next scene' })).toHaveAttribute('title', 'Next scene')
  })
})

describe('SegmentedControl', () => {
  it('is a labelled group of native radios', async () => {
    const onChange = vi.fn()
    render(
      <SegmentedControl
        label="Reduce motion"
        value="system"
        options={[
          { value: 'system', label: 'System' },
          { value: 'on', label: 'On' },
        ]}
        onChange={onChange}
      />,
    )
    expect(screen.getByRole('group', { name: 'Reduce motion' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'On' }))
    expect(onChange).toHaveBeenCalledWith('on')
  })
})
