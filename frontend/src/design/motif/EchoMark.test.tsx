import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { EchoMark } from './EchoMark'

describe('EchoMark', () => {
  it('is decorative unless labelled', () => {
    const { container } = render(<EchoMark />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('is an image with a name when labelled', () => {
    render(<EchoMark label="The AppleEcho mark" />)
    expect(screen.getByRole('img', { name: 'The AppleEcho mark' })).toBeInTheDocument()
  })

  it('adds the travelling ripple only when animated', () => {
    const { container, rerender } = render(<EchoMark />)
    expect(container.querySelector('.echo-ping')).toBeNull()
    rerender(<EchoMark animated />)
    expect(container.querySelector('.echo-ping')).not.toBeNull()
    expect(container.querySelector('svg')).toHaveClass('echo-mark--animated')
  })

  it('gives every instance its own, URL-safe gradient id', () => {
    const { container } = render(
      <>
        <EchoMark />
        <EchoMark />
      </>,
    )
    const ids = [...container.querySelectorAll('linearGradient')].map((gradient) => gradient.id)
    expect(new Set(ids).size).toBe(2)
    for (const id of ids) expect(id).toMatch(/^echo-[\w-]+$/)
  })
})
