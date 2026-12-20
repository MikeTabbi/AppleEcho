import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { DataStatusProvider } from '../../data/DataStatusProvider'
import { EchoDesignProvider } from '../../design/provider/EchoDesignProvider'
import { PreferencesProvider } from '../../preferences/PreferencesProvider'
import { installSession } from '../../test/api'
import { fakeDataApi } from '../../test/fakeApi'
import { Settings } from './Settings'

function setup(initial = {}) {
  installSession()
  const api = fakeDataApi(initial)
  render(
    <EchoDesignProvider>
      <PreferencesProvider>
        <DataStatusProvider>
          <Settings />
        </DataStatusProvider>
      </PreferencesProvider>
    </EchoDesignProvider>,
  )
  return { api, user: userEvent.setup() }
}

const card = (title: string) => screen.getByRole('heading', { name: title, level: 3 }).closest('[data-source]') as HTMLElement

describe('Data & privacy', () => {
  it('starts in synthetic mode with nothing consented and content analytics off', async () => {
    setup()
    await screen.findByRole('heading', { name: 'Sources AppleEcho may use' })
    expect(screen.getByRole('radio', { name: 'Synthetic' })).toBeChecked()
    for (const title of ['Messages', 'FaceTime history', 'Phone calls', 'Contacts', 'Message-content analytics (optional)']) {
      expect(within(card(title)).getByText('Off')).toBeInTheDocument()
    }
    expect(within(card('Message-content analytics (optional)')).getByRole('button', { name: 'Review and enable' })).toBeDisabled()
  })

  it('enabling a source requires reading the explanation and confirming it', async () => {
    const { api, user } = setup()
    await screen.findByRole('heading', { name: 'FaceTime history' })
    await user.click(within(card('FaceTime history')).getByRole('button', { name: 'Review and enable' }))
    const dialog = await screen.findByRole('dialog', { name: 'FaceTime history' })
    expect(within(dialog).getByText(/does not give AppleEcho permission/)).toBeInTheDocument()
    expect(within(dialog).getByText(/separate from macOS permissions/)).toBeInTheDocument()
    const enable = within(dialog).getByRole('button', { name: 'Enable FaceTime' })
    expect(enable).toBeDisabled()
    await user.click(within(dialog).getByRole('checkbox'))
    await user.click(enable)
    await waitFor(() => expect(api.status.consent.facetime.enabled).toBe(true))
    expect(within(card('FaceTime history')).getByText('Enabled')).toBeInTheDocument()
  })

  it('consent given to an older explanation shows as needing review, and re-enabling asks again', async () => {
    const stale = { enabled: true, granted_utc: 'x', explanation_version: 0 }
    const off = { enabled: false, granted_utc: null, explanation_version: null }
    const { api, user } = setup({ consent: { messages: off, facetime: stale, phone: off, contacts: off, message_content: off } })
    await screen.findByRole('heading', { name: 'FaceTime history' })
    const facetime = card('FaceTime history')
    expect(within(facetime).getByText('Review needed')).toBeInTheDocument()
    await user.click(within(facetime).getByRole('button', { name: 'Review again' }))
    const dialog = await screen.findByRole('dialog', { name: 'FaceTime history' })
    await user.click(within(dialog).getByRole('checkbox'))
    await user.click(within(dialog).getByRole('button', { name: 'Enable FaceTime' }))
    await waitFor(() => expect(api.status.consent.facetime.explanation_version).toBe(1))
    expect(within(card('FaceTime history')).getByText('Enabled')).toBeInTheDocument()
  })

  it('turning a source off is one step, and withdraws dependent content analytics', async () => {
    const on = { enabled: true, granted_utc: 'x', explanation_version: 1 }
    const off = { enabled: false, granted_utc: null, explanation_version: null }
    const { api, user } = setup({ consent: { messages: on, facetime: off, phone: off, contacts: off, message_content: on } })
    await screen.findByRole('heading', { name: 'Messages' })
    await user.click(within(card('Messages')).getByRole('button', { name: 'Turn off Messages' }))
    await waitFor(() => expect(api.status.consent.messages.enabled).toBe(false))
    expect(api.status.consent.message_content.enabled).toBe(false)
  })

  it('real mode says plainly that it has no data, and returns to synthetic in one click', async () => {
    const { api, user } = setup()
    await user.click(await screen.findByRole('radio', { name: 'Real (Phase 3)' }))
    const notice = await screen.findByTestId('real-mode-notice')
    expect(notice).toHaveTextContent('switched off until Phase 3 is authorized')
    await user.click(within(notice).getByRole('button', { name: 'Return to synthetic mode' }))
    await waitFor(() => expect(api.status.mode).toBe('synthetic'))
  })

  it('simulated macOS conditions are labelled as simulation and change the stored condition', async () => {
    const { api, user } = setup()
    expect(await screen.findByText(/No permission is requested and nothing on this Mac is checked/)).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'FaceTime' }), 'denied')
    await waitFor(() => expect(api.status.simulated_conditions?.facetime).toBe('denied'))
  })

  it('clears generated data and withdraws all consent', async () => {
    const on = { enabled: true, granted_utc: 'x', explanation_version: 1 }
    const { api, user } = setup({ mode: 'real', consent: { messages: on, facetime: on, phone: on, contacts: on, message_content: on } })
    await user.click(await screen.findByRole('button', { name: 'Clear generated data' }))
    await waitFor(() => expect(api.cleared).toBe(1))
    expect(await screen.findByText('Generated results cleared.', { selector: '.glass' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Withdraw all consent' }))
    await waitFor(() => expect(api.status.mode).toBe('synthetic'))
    expect(Object.values(api.status.consent).every((c) => !c.enabled)).toBe(true)
  })

  it('the shortcut and contact display preferences persist (not communication data)', async () => {
    const { user } = setup()
    await screen.findByRole('heading', { name: 'Shortcuts' })
    await user.click(screen.getByRole('radio', { name: 'Off' }))
    await user.click(screen.getByRole('radio', { name: 'Initials' }))
    expect(JSON.parse(localStorage.getItem('appleecho.preferences.v1') ?? '{}')).toEqual({ shortcuts: false, contactDisplay: 'initials' })
  })

  it('contact rules are offered per person, with four distinct behaviours', async () => {
    const { api, user } = setup()
    const select = await screen.findByRole('combobox', { name: 'Privacy rule for Sasha Ivanova' })
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Show normally',
      'Hide name',
      'Hide identity',
      'Exclude from rankings',
      'Exclude entirely',
    ])
    await user.selectOptions(select, 'hide_identity')
    await waitFor(() => expect(api.mock).toHaveBeenCalledWith('/api/privacy/contacts/6', expect.objectContaining({ body: '{"rule":"hide_identity"}' })))
  })
})
