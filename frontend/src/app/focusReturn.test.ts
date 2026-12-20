import { describe, expect, it } from 'vitest'

import { rememberFocus, restoreFocus } from './focusReturn'

describe('focus return across screens', () => {
  it('focuses the element that opened the other screen, once', () => {
    document.body.innerHTML = '<button data-focus-key="wrapped-2026">Play</button><button>Other</button>'
    rememberFocus('wrapped-2026')
    expect(restoreFocus()).toBe(true)
    expect(document.activeElement).toHaveTextContent('Play')
    ;(document.querySelectorAll('button')[1] as HTMLElement).focus()
    expect(restoreFocus()).toBe(false) // already used
    expect(document.activeElement).toHaveTextContent('Other')
  })

  it('waits until the screen with that element is shown', () => {
    document.body.innerHTML = '<p>loading</p>'
    rememberFocus('wrapped-2025')
    expect(restoreFocus()).toBe(false)
    document.body.innerHTML = '<button data-focus-key="wrapped-2025">2025</button>'
    expect(restoreFocus()).toBe(true)
  })
})
