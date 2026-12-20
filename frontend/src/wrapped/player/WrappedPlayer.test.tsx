import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { EchoDesignProvider } from '../../design/provider/EchoDesignProvider'
import { mockMatchMedia } from '../../test/setup'
import type { ContactDisplayMode } from '../../privacy/contacts'
import type { WrappedInput } from '../engine/types'
import { synthetic2026, withMetrics } from '../test/fixtures'
import { WrappedPlayer } from './WrappedPlayer'

function setup(options: { input?: WrappedInput; shortcuts?: boolean; contactDisplay?: ContactDisplayMode } = {}) {
  const onExit = vi.fn()
  const onSelectYear = vi.fn()
  const view = render(
    <EchoDesignProvider initialThemeId="frost">
      <WrappedPlayer
        input={options.input ?? synthetic2026}
        onExit={onExit}
        onSelectYear={onSelectYear}
        shortcuts={options.shortcuts}
        contactDisplay={options.contactDisplay}
      />
    </EchoDesignProvider>,
  )
  return { ...view, onExit, onSelectYear, user: userEvent.setup() }
}

async function jumpTo(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole('button', { name: /Begin/ })) // progress appears once the story starts
  await user.click(screen.getByRole('button', { name: label }))
}

const currentScene = () => document.querySelector('.wrapped-player')?.getAttribute('data-scene')
const pauseButton = () => screen.getByRole('button', { name: /^(Pause|Resume)$/ })

describe('WrappedPlayer', () => {
  it('opens on the year, with Begin and a live description', () => {
    setup()
    expect(currentScene()).toBe('echo-begins')
    expect(screen.getByRole('heading', { name: 'Your 2026' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Begin/ })).toBeInTheDocument()
    expect(screen.getByText(/Scene 1 of 6\. AppleEcho Wrapped, 2026/)).toBeInTheDocument()
    // The story uses the scene's theme, not the user's saved one.
    expect(document.documentElement.dataset.theme).toBe('echo-aurora')
  })

  it('Begin starts the story on scene 2 and the progress marks it current', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: /Begin/ }))
    expect(currentScene()).toBe('year-of-conversations')
    expect(screen.getByRole('button', { name: 'Scene 2 of 6: A Year of Conversations' })).toHaveAttribute('aria-current', 'step')
    expect(screen.getByText(/You exchanged 17,809 messages/)).toBeInTheDocument()
  })

  it('arrow keys move between scenes and change the theme with them', async () => {
    const { user } = setup()
    await user.keyboard('{ArrowRight}')
    await user.keyboard('{ArrowRight}')
    expect(currentScene()).toBe('facetime-era')
    expect(document.documentElement.dataset.theme).toBe('emerald-flow')
    await user.keyboard('{ArrowLeft}')
    expect(currentScene()).toBe('year-of-conversations')
  })

  it('the progress segments jump straight to a scene', async () => {
    const { user } = setup()
    await jumpTo(user, 'Scene 5 of 6: The FaceTimer')
    expect(currentScene()).toBe('communication-personality')
    expect(screen.getByText('A playful label from simple counting rules, not a personality assessment.')).toBeInTheDocument()
  })

  it('Space and the pause button pause and resume', async () => {
    const { user } = setup()
    await user.keyboard('{ArrowRight}')
    ;(document.querySelector('.wrapped-player') as HTMLElement).focus()
    await user.keyboard(' ')
    expect(pauseButton()).toHaveAccessibleName('Resume')
    expect(screen.getByRole('status')).toHaveTextContent('Paused')
    await user.click(pauseButton())
    expect(pauseButton()).toHaveAccessibleName('Pause')
  })

  it('a contact drill-down pauses the story and Escape closes it without leaving', async () => {
    const { user, onExit } = setup()
    await jumpTo(user, 'Scene 4 of 6: Your Inner Circle')
    await user.click(screen.getByRole('button', { name: /Sasha Ivanova, number 1, 4,153 messages exchanged/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Sasha Ivanova' })
    expect(within(dialog).getByText('4,153')).toBeInTheDocument()
    expect(within(dialog).getByText('214 days')).toBeInTheDocument()
    expect(screen.getByText('Paused while you explore')).toBeInTheDocument()
    expect(pauseButton()).toHaveAccessibleName('Pause') // not a user pause
    await user.keyboard('{ArrowRight}')
    expect(currentScene()).toBe('inner-circle') // arrows stay inside the open dialog
    await user.keyboard('{Escape}')
    expect(screen.queryByText('Paused while you explore')).not.toBeInTheDocument()
    expect(onExit).not.toHaveBeenCalled()
    expect(currentScene()).toBe('inner-circle')
  })

  it('the sent-and-received breakdown is an interactive statistic that pauses', async () => {
    const { user } = setup()
    await user.keyboard('{ArrowRight}')
    const stat = screen.getByRole('button', { name: /17,809 messages\. Show sent and received/ })
    await user.click(stat)
    expect(stat).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('7,952')).toBeInTheDocument()
    expect(screen.getByText('55.3% of all messages')).toBeInTheDocument()
    expect(screen.getByText('Paused while you explore')).toBeInTheDocument()
  })

  it('a hidden window pauses playback', () => {
    setup()
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(document.querySelector('.wrapped-player')).toHaveAttribute('data-paused', 'true')
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(document.querySelector('.wrapped-player')).toHaveAttribute('data-paused', 'false')
  })

  it('Replay returns to the opening, and Home goes to the first scene', async () => {
    const { user } = setup()
    await jumpTo(user, 'Scene 6 of 6: 2026 in numbers')
    expect(screen.getByText('Every connection leaves an echo.', { selector: '.sr-only' })).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: /Replay/ })[0] as HTMLElement)
    expect(currentScene()).toBe('echo-begins')
    await user.keyboard('{ArrowRight}{Home}')
    expect(currentScene()).toBe('echo-begins')
  })

  it('the export preview says it is a preview and hides names by default', async () => {
    const { user } = setup()
    await jumpTo(user, 'Scene 6 of 6: 2026 in numbers')
    await user.click(screen.getByRole('button', { name: /Export preview/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Export preview' })
    expect(within(dialog).getByText('This is a preview only.')).toBeInTheDocument()
    expect(within(dialog).getByText(/streak with Contact A/)).toBeInTheDocument()
    expect(within(dialog).queryByText(/Sasha/)).not.toBeInTheDocument()
  })

  it('Escape leaves Wrapped and restores the user theme', async () => {
    const { user, onExit, unmount } = setup()
    await user.keyboard('{Escape}')
    expect(onExit).toHaveBeenCalledOnce()
    unmount()
  })

  it('offers both synthetic years', async () => {
    const { user, onSelectYear } = setup()
    await user.click(screen.getByRole('radio', { name: '2025' }))
    expect(onSelectYear).toHaveBeenCalledWith(2025)
  })

  it('renders the SVG stage when WebGL is unavailable', () => {
    setup()
    expect(screen.getByTestId('echo-stage')).toHaveAttribute('data-renderer', 'svg')
  })

  it('under reduced motion shows final values without counting', async () => {
    mockMatchMedia(['(prefers-reduced-motion: reduce)'])
    const { user } = setup()
    await user.keyboard('{ArrowRight}')
    const digits = document.querySelector('.stat-button [aria-hidden]')
    expect(digits).toHaveTextContent('17,809')
    expect(document.documentElement.dataset.reduceMotion).toBe('true')
  })

  it('keeps single-key shortcuts away from focused controls', () => {
    setup()
    const begin = screen.getByRole('button', { name: /Begin/ })
    begin.focus()
    fireEvent.keyDown(begin, { key: ' ' })
    expect(currentScene()).toBe('echo-begins')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('with single-key shortcuts off, arrows, Space and Home do nothing, but Escape and the controls work', async () => {
    const { user, onExit } = setup({ shortcuts: false })
    await user.keyboard('{ArrowRight}{PageDown}')
    expect(currentScene()).toBe('echo-begins')
    await user.click(screen.getByRole('button', { name: /Begin/ }))
    await user.click(screen.getByRole('button', { name: 'Next scene' }))
    expect(currentScene()).toBe('facetime-era')
    ;(document.querySelector('.wrapped-player') as HTMLElement).focus()
    await user.keyboard(' {Home}')
    expect(pauseButton()).toHaveAccessibleName('Pause')
    expect(currentScene()).toBe('facetime-era')
    await user.keyboard('{Escape}')
    expect(onExit).toHaveBeenCalledOnce()
  })

  it('arrow keys in the theme menu choose a theme instead of changing the scene', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: /Begin/ }))
    const select = screen.getByRole('combobox', { name: 'Theme' })
    select.focus()
    fireEvent.keyDown(select, { key: 'ArrowRight' })
    fireEvent.keyDown(select, { key: 'ArrowLeft' })
    fireEvent.keyDown(select, { key: ' ' })
    expect(currentScene()).toBe('year-of-conversations')
    expect(pauseButton()).toHaveAccessibleName('Pause')
  })

  it('"About this recap" explains coverage and lists scenes that were left out', async () => {
    const input = withMetrics(synthetic2026, (i) => {
      i.metrics.facetime = null
      i.coverage.unavailable = { 'facetime.duration': 'permission_denied' }
    })
    const { user } = setup({ input })
    expect(screen.getByText('This year is still in progress.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'About this recap' }))
    const dialog = await screen.findByRole('dialog', { name: 'About this recap' })
    expect(within(dialog).getByText(/every person and number is fictional/)).toBeInTheDocument()
    expect(within(dialog).getByText('Your FaceTime Era')).toBeInTheDocument()
    expect(within(dialog).getByText('FaceTime history is not allowed by macOS.')).toBeInTheDocument()
    expect(within(dialog).getByText(/do not prove that every conversation/)).toBeInTheDocument()
  })

  it('the anonymous display mode applies to spheres, labels, the drill-down and the export', async () => {
    const { user } = setup({ contactDisplay: 'anonymous' })
    await jumpTo(user, 'Scene 4 of 6: Your Inner Circle')
    expect(screen.queryByText(/Sasha/)).not.toBeInTheDocument()
    // jsdom reports a zero-size stage, so the scene uses its phone layout: a ranked list.
    const list = screen.getByRole('list', { name: 'Your top five' })
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '1Contact A4,153',
      '2Contact B1,543',
      '3Contact C991',
      '4Contact D653',
      '5Contact E547',
    ])
    await user.click(screen.getByRole('button', { name: /Contact A, number 1, 4,153 messages exchanged/ }))
    expect(await screen.findByRole('dialog', { name: 'Contact A' })).toBeInTheDocument()
  })

  it('withheld per-person statistics read "Not available", never zero', async () => {
    const input = withMetrics(synthetic2026, (i) => {
      for (const c of i.metrics.people?.top ?? []) Object.assign(c, { facetime_calls: null, facetime_seconds: null })
    })
    const { user } = setup({ input })
    await jumpTo(user, 'Scene 4 of 6: Your Inner Circle')
    await user.click(screen.getByRole('button', { name: /Sasha Ivanova, number 1/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Sasha Ivanova' })
    expect(within(dialog).getByText('FaceTime history is unavailable')).toBeInTheDocument()
    expect(within(dialog).queryByText('0 calls')).not.toBeInTheDocument()
  })

  it('the export preview can leave people out entirely', async () => {
    const { user } = setup()
    await jumpTo(user, 'Scene 6 of 6: 2026 in numbers')
    await user.click(screen.getByRole('button', { name: /Export preview/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Export preview' })
    const card = within(dialog).getByLabelText('Preview of the vertical summary image')
    expect(card).toHaveTextContent('streak with Contact A')
    await user.click(within(dialog).getByRole('radio', { name: 'No people' }))
    expect(card).not.toHaveTextContent('Contact')
    expect(card).not.toHaveTextContent('Most messages')
    expect(card).toHaveTextContent('214 days streak')
    await user.click(within(dialog).getByRole('radio', { name: 'First names' }))
    expect(card).toHaveTextContent('streak with Sasha')
    expect(card).not.toHaveTextContent('Ivanova') // first names only
  })
})
