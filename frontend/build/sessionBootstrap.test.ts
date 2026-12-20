// @vitest-environment node
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  type DocumentRequest,
  documentFor,
  injectSession,
  isDocumentRequest,
  isLoopbackHost,
  isTopLevelNavigation,
  readSessionToken,
  SESSION_ELEMENT_ID,
} from './sessionBootstrap'

// A fictional token with the shape of secrets.token_urlsafe(32): 43 urlsafe characters.
const TOKEN = 'Abc_def-0123456789abcdefghijklmnopqrstuvwxy'
const HTML = '<!doctype html><html><head><title>t</title></head><body></body></html>'
const UID = process.getuid?.()

const navigation = (headers: Record<string, string> = {}): DocumentRequest => ({
  method: 'GET',
  url: '/',
  headers: { host: '127.0.0.1:5173', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document', ...headers },
})

let dir = ''
let file = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ae-session-test-'))
  file = join(dir, 'session.json')
  writeFileSync(file, JSON.stringify({ token: TOKEN, pid: 1, port: 8787 }), { mode: 0o600 })
  chmodSync(file, 0o600)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('which requests are the document', () => {
  it('accepts / and /index.html for GET and HEAD only', () => {
    expect(isDocumentRequest({ method: 'GET', url: '/', headers: {} })).toBe(true)
    expect(isDocumentRequest({ method: 'HEAD', url: '/index.html?x=1', headers: {} })).toBe(true)
    expect(isDocumentRequest({ method: 'POST', url: '/', headers: {} })).toBe(false)
    expect(isDocumentRequest({ method: 'GET', url: '/src/main.tsx', headers: {} })).toBe(false)
    expect(isDocumentRequest({ method: 'GET', url: '/api/data/status', headers: {} })).toBe(false)
  })

  it('treats only a top-level navigation as eligible for the token', () => {
    expect(isTopLevelNavigation(navigation())).toBe(true)
    expect(isTopLevelNavigation(navigation({ 'sec-fetch-dest': 'iframe' }))).toBe(false)
    expect(isTopLevelNavigation(navigation({ 'sec-fetch-mode': 'cors', 'sec-fetch-dest': 'empty' }))).toBe(false)
    expect(isTopLevelNavigation({ method: 'GET', url: '/', headers: {} })).toBe(false) // no fetch metadata
  })

  it('accepts only this server’s loopback Host (DNS rebinding)', () => {
    expect(isLoopbackHost(navigation(), 5173)).toBe(true)
    expect(isLoopbackHost(navigation({ host: 'localhost:5173' }), 5173)).toBe(true)
    expect(isLoopbackHost(navigation({ host: 'evil.example:5173' }), 5173)).toBe(false)
    expect(isLoopbackHost(navigation({ host: '127.0.0.1:4173' }), 5173)).toBe(false)
  })
})

describe('reading the token file', () => {
  it('reads a private, well-formed file', () => {
    expect(readSessionToken(file, UID)).toBe(TOKEN)
  })

  it('refuses a file other users can read', () => {
    chmodSync(file, 0o644)
    expect(readSessionToken(file, UID)).toBeNull()
  })

  it('refuses a symbolic link', () => {
    const link = join(dir, 'link.json')
    symlinkSync(file, link)
    expect(readSessionToken(link, UID)).toBeNull()
  })

  it('refuses a file owned by someone else', () => {
    expect(readSessionToken(file, (UID ?? 0) + 1)).toBeNull()
  })

  it('refuses missing files, bad JSON and malformed tokens', () => {
    expect(readSessionToken(join(dir, 'absent.json'), UID)).toBeNull()
    writeFileSync(file, 'not json', { mode: 0o600 })
    expect(readSessionToken(file, UID)).toBeNull()
    writeFileSync(file, JSON.stringify({ token: 'short' }), { mode: 0o600 })
    expect(readSessionToken(file, UID)).toBeNull()
    writeFileSync(file, JSON.stringify({ token: `${TOKEN}"</script><script>alert(1)` }), { mode: 0o600 })
    expect(readSessionToken(file, UID)).toBeNull()
  })
})

describe('the served document', () => {
  const options = () => ({ tokenFile: file, port: 5173, uid: UID })

  it('carries the token, as inert JSON, for a navigation', () => {
    const html = documentFor(navigation(), HTML, options())
    expect(html).toContain(`<script type="application/json" id="${SESSION_ELEMENT_ID}">{"token":"${TOKEN}"}</script></head>`)
  })

  it('never carries it for fetches, iframes or foreign hosts', () => {
    for (const request of [
      { method: 'GET', url: '/', headers: { host: '127.0.0.1:5173' } },
      navigation({ 'sec-fetch-dest': 'iframe' }),
      navigation({ 'sec-fetch-mode': 'cors', 'sec-fetch-dest': 'empty' }),
      navigation({ host: 'evil.example:5173' }),
    ]) {
      expect(documentFor(request, HTML, options())).toBe(HTML)
    }
  })

  it('is served without a token when the API is not running', () => {
    rmSync(file)
    expect(documentFor(navigation(), HTML, options())).toBe(HTML)
  })

  it('refuses to inject anything that is not a token', () => {
    expect(() => injectSession(HTML, '"><script>')).toThrow()
  })
})
