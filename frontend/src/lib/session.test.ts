import { afterEach, describe, expect, it, vi } from 'vitest'

import { installSession, TEST_TOKEN } from '../test/api'
import { authorization, hasSession, resetSessionForTests } from './session'

afterEach(() => resetSessionForTests())

describe('session token', () => {
  it('is read once from the document, then removed from the page', () => {
    installSession()
    expect(authorization()).toEqual({ Authorization: `Bearer ${TEST_TOKEN}` })
    expect(document.getElementById('appleecho-session')).toBeNull()
    expect(hasSession()).toBe(true)
  })

  it('is never written to browser storage', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    installSession()
    authorization()
    expect(setItem).not.toHaveBeenCalled()
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(TEST_TOKEN)
    expect(document.cookie).not.toContain(TEST_TOKEN)
  })

  it('sends nothing when the page has no session', () => {
    installSession(null)
    expect(authorization()).toEqual({})
    expect(hasSession()).toBe(false)
  })

  it('ignores a malformed element', () => {
    installSession('too-short')
    expect(hasSession()).toBe(false)
  })
})
