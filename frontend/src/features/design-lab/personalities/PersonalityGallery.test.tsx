import { render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { EchoDesignProvider } from '../../../design/provider/EchoDesignProvider'
import { ENVIRONMENTS } from '../../../wrapped/scenes/personality/environments'
import personas from './personas.synthetic.json'
import { PersonalityGallery } from './PersonalityGallery'

const IDS = ['night_owl', 'storyteller', 'facetimer', 'social_butterfly', 'minimalist', 'loyalist', 'comedian', 'double_texter']

describe('personality gallery', () => {
  it('has one synthetic persona per classification, each won by its own rule', () => {
    const list = personas as unknown as { persona: string; text_analytics: boolean; wrapped: { provenance: { is_synthetic: boolean }; metrics: { archetype: { winner: string } } } }[]
    expect(list.map((p) => p.persona).sort()).toEqual([...IDS].sort())
    for (const p of list) {
      expect(p.wrapped.metrics.archetype.winner).toBe(p.persona)
      expect(p.wrapped.provenance.is_synthetic).toBe(true)
    }
    // Text analytics is enabled only where a text rule needs it.
    expect(list.filter((p) => p.text_analytics).map((p) => p.persona).sort()).toEqual(['comedian', 'minimalist', 'storyteller'])
  })

  it('gives every classification its own environment', () => {
    const components = IDS.map((id) => ENVIRONMENTS[id as keyof typeof ENVIRONMENTS])
    expect(new Set(components).size).toBe(IDS.length)
  })

  it('selects a persona, shows its environment and the statistics that chose it', async () => {
    const user = userEvent.setup()
    render(
      <EchoDesignProvider>
        <PersonalityGallery />
      </EchoDesignProvider>,
    )
    const group = screen.getByRole('radiogroup', { name: 'Personality' })
    expect(within(group).getAllByRole('radio')).toHaveLength(8)
    await user.click(within(group).getByRole('radio', { name: 'The Comedian' }))
    expect(within(group).getByRole('radio', { name: 'The Comedian' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('group', { name: /The Comedian environment preview, desktop layout/ })).toBeInTheDocument()
    const winner = screen.getByRole('table').querySelector('[data-winner="true"]') as HTMLElement
    expect(winner).toHaveTextContent('The Comedian')
    expect(winner).toHaveTextContent('Chosen')
    expect(screen.getByText(/synthetic text analytics enabled/)).toBeInTheDocument()
    await user.click(screen.getByText('Phone', { selector: 'label *, label' }))
    expect(screen.getByRole('group', { name: /phone layout/ })).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /Reduced motion \(this preview\)/ }))
    expect(screen.getByRole('checkbox', { name: /Reduced motion \(this preview\)/ })).toBeChecked()
  })

  it('applies a chosen theme while open and restores the page theme afterwards', async () => {
    const user = userEvent.setup()
    function Host() {
      const [open, setOpen] = useState(true)
      return (
        <>
          <button type="button" onClick={() => setOpen(false)}>
            Close gallery
          </button>
          {open ? <PersonalityGallery /> : null}
        </>
      )
    }
    render(
      <EchoDesignProvider initialThemeId="echo-aurora">
        <Host />
      </EchoDesignProvider>,
    )
    await user.selectOptions(screen.getByRole('combobox', { name: 'Theme' }), 'frost')
    expect(document.documentElement.dataset.theme).toBe('frost')
    await user.click(screen.getByRole('button', { name: 'Close gallery' }))
    expect(document.documentElement.dataset.theme).toBe('echo-aurora')
  })
})
