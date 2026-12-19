import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { mockMatchMedia } from '../../test/setup'
import { themes } from '../themes/themes'
import { useEchoDesign } from './context'
import { EchoDesignProvider } from './EchoDesignProvider'

const STORAGE_KEY = 'appleecho.design.v1'

function Probe() {
  const { theme, setThemeId, setPreference, accessibility } = useEchoDesign()
  return (
    <div>
      <p data-testid="theme">{theme.id}</p>
      <p data-testid="reduce-motion">{String(accessibility.reduceMotion)}</p>
      <button onClick={() => setThemeId('frost')}>Use Frost</button>
      <button onClick={() => setPreference('reduceTransparency', 'on')}>Solid glass</button>
      <button onClick={() => setPreference('reduceMotion', 'off')}>Allow motion</button>
      <button onClick={() => setPreference('increaseContrast', 'on')}>More contrast</button>
    </div>
  )
}

const renderProbe = () =>
  render(
    <EchoDesignProvider>
      <Probe />
    </EchoDesignProvider>,
  )

describe('EchoDesignProvider', () => {
  it('writes the default theme and motion tokens to the document', () => {
    renderProbe()
    const root = document.documentElement
    expect(root.dataset.theme).toBe('echo-aurora')
    expect(root.style.getPropertyValue('--ae-canvas')).toBe(themes['echo-aurora'].color.canvas)
    expect(root.style.getPropertyValue('--ae-duration-quick')).toBe('200ms')
    expect(root.dataset.reduceMotion).toBe('false')
  })

  it('switches theme and remembers the choice', async () => {
    renderProbe()
    await userEvent.click(screen.getByRole('button', { name: 'Use Frost' }))
    expect(document.documentElement.dataset.theme).toBe('frost')
    expect(document.documentElement.style.getPropertyValue('--ae-text')).toBe(themes.frost.color.text)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').themeId).toBe('frost')
  })

  it('restores a saved theme and ignores corrupt storage', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ themeId: 'prism' }))
    const { unmount } = renderProbe()
    expect(screen.getByTestId('theme')).toHaveTextContent('prism')
    unmount()
    localStorage.setItem(STORAGE_KEY, '{not json')
    renderProbe()
    expect(screen.getByTestId('theme')).toHaveTextContent('echo-aurora')
  })

  it("follows the Mac's reduced-motion setting and allows an override", async () => {
    mockMatchMedia(['(prefers-reduced-motion: reduce)'])
    renderProbe()
    expect(screen.getByTestId('reduce-motion')).toHaveTextContent('true')
    expect(document.documentElement.dataset.reduceMotion).toBe('true')
    await userEvent.click(screen.getByRole('button', { name: 'Allow motion' }))
    expect(screen.getByTestId('reduce-motion')).toHaveTextContent('false')
  })

  it('turns glass solid under reduced transparency', async () => {
    renderProbe()
    await userEvent.click(screen.getByRole('button', { name: 'Solid glass' }))
    const root = document.documentElement
    expect(root.dataset.reduceTransparency).toBe('true')
    expect(root.style.getPropertyValue('--ae-glass-fill')).toBe(themes['echo-aurora'].color.surface)
  })

  it('raises secondary text to full strength under increased contrast', async () => {
    renderProbe()
    await userEvent.click(screen.getByRole('button', { name: 'More contrast' }))
    const root = document.documentElement
    expect(root.dataset.contrast).toBe('more')
    expect(root.style.getPropertyValue('--ae-text-muted')).toBe(themes['echo-aurora'].color.text)
  })
})

function OverrideProbe() {
  const { chosenThemeId, setThemeOverride } = useEchoDesign()
  return (
    <>
      <output data-testid="chosen">{chosenThemeId}</output>
      <button type="button" onClick={() => setThemeOverride('prism')}>Override</button>
      <button type="button" onClick={() => setThemeOverride(null)}>Clear</button>
    </>
  )
}

describe('theme override (Wrapped scenes)', () => {
  it('shows the override without saving it, and returns to the user theme', async () => {
    const user = userEvent.setup()
    render(
      <EchoDesignProvider initialThemeId="frost">
        <OverrideProbe />
      </EchoDesignProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Override' }))
    expect(document.documentElement.dataset.theme).toBe('prism')
    expect(screen.getByTestId('chosen')).toHaveTextContent('frost')
    expect(localStorage.getItem(STORAGE_KEY) ?? '').not.toContain('prism')
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(document.documentElement.dataset.theme).toBe('frost')
  })
})
