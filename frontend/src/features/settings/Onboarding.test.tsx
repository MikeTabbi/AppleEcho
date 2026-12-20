import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { DataStatusProvider } from '../../data/DataStatusProvider'
import { EchoDesignProvider } from '../../design/provider/EchoDesignProvider'
import { installSession } from '../../test/api'
import { fakeDataApi } from '../../test/fakeApi'
import { Onboarding } from './Onboarding'

function setup() {
  installSession()
  const api = fakeDataApi()
  render(
    <EchoDesignProvider>
      <DataStatusProvider>
        <Onboarding />
      </DataStatusProvider>
    </EchoDesignProvider>,
  )
  return { api, user: userEvent.setup() }
}

describe('simulated onboarding', () => {
  it('walks through consent, a simulated macOS answer, and finishes in synthetic mode', async () => {
    const { api, user } = setup()
    expect(screen.getByRole('heading', { name: 'Your conversations stay on this Mac' })).toHaveFocus()
    expect(screen.getByText(/No macOS permission will be requested/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText(/Granting one does not grant the other/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    // Content analytics cannot be chosen before Messages, and is off by default.
    const content = await screen.findByRole('checkbox', { name: /Message-content analytics/ })
    expect(content).toBeDisabled()
    expect(content).not.toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: /^Messages/ }))
    await user.click(screen.getByRole('checkbox', { name: /FaceTime history/ }))
    expect(content).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Confirm and continue' }))
    await waitFor(() => expect(api.status.consent.messages.enabled).toBe(true))
    expect(api.status.consent.facetime.enabled).toBe(true)
    expect(api.status.consent.message_content.enabled).toBe(false)

    await user.click(await screen.findByRole('button', { name: 'Simulate: denied' }))
    expect(await screen.findByText(/macOS said no \(simulated\)/)).toBeInTheDocument()
    expect(api.status.simulated_conditions?.messages).toBe('denied')
    expect(api.status.simulated_conditions?.contacts).toBe('not_determined') // only the chosen sources
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('list', { name: 'Your choices' })).toHaveTextContent('Messagesenabled')
    await user.click(screen.getByRole('button', { name: 'Finish' }))
    await waitFor(() => expect(api.status.onboarding_completed).toBe(true))
    expect(api.status.mode).toBe('synthetic')
  })
})
