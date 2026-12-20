import '@testing-library/jest-dom/vitest'

import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'

/** jsdom has no matchMedia. Default: the Mac reports no accessibility preference. */
export function mockMatchMedia(matching: string[] = []) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: matching.includes(query),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  })
}

/** jsdom has no ResizeObserver; the player and stage only need the initial callback. */
class ResizeObserverStub {
  private readonly callback: ResizeObserverCallback
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
  }
  observe(target: Element) {
    this.callback([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver)
  }
  unobserve() {}
  disconnect() {}
}

// Build-tool tests (frontend/build) run in Node, without a DOM.
const hasDom = typeof window !== 'undefined'

beforeEach(() => {
  if (!hasDom) return
  mockMatchMedia()
  Object.defineProperty(window, 'ResizeObserver', { configurable: true, writable: true, value: ResizeObserverStub })
  // jsdom has no canvas: report no 2D or WebGL context instead of logging "not implemented".
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { configurable: true, writable: true, value: () => null })
})

afterEach(() => {
  if (!hasDom) return
  cleanup()
  localStorage.clear()
  const root = document.documentElement
  root.removeAttribute('style')
  for (const key of Object.keys(root.dataset)) delete root.dataset[key]
})
