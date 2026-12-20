import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Plugin } from 'vite'

/**
 * Session bootstrap for the dev and preview servers (docs/SECURITY.md, "Bootstrap").
 *
 * The API creates a new token at every launch and writes it to `.run/session.json` (folder 0700,
 * file 0600). This plugin reads that file each time a browser navigates to the app and places the
 * token inside the HTML document it returns, as a non-executable JSON element. The UI reads it
 * once into memory (src/lib/session.ts) and removes the element.
 *
 * The token is added only when all of these hold:
 * - the request is a top-level navigation to the document (`Sec-Fetch-Mode: navigate` and
 *   `Sec-Fetch-Dest: document`). A `fetch()` or an `<iframe>` from another page never gets it;
 * - the `Host` header is this server's loopback address (DNS rebinding, on top of Vite's own
 *   `allowedHosts` check);
 * - the token file is a regular file owned by this user and readable by nobody else.
 *
 * It is never written into a build: `vite build` output contains no token, and the response is
 * marked `no-store` so the browser does not cache it. Both servers run with CORS off, so no other
 * origin can read a response from them.
 */

export const SESSION_ELEMENT_ID = 'appleecho-session'

/** A urlsafe base64 token of at least 256 bits (Python's `secrets.token_urlsafe(32)`). */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43,128}$/

export const DOCUMENT_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "frame-ancestors 'none'",
}

export interface DocumentRequest {
  method?: string
  url?: string
  headers: Record<string, string | string[] | undefined>
}

function header(request: DocumentRequest, name: string): string | undefined {
  const value = request.headers[name]
  return Array.isArray(value) ? value[0] : value
}

/** Does this request ask for the app's HTML document (`/` or `/index.html`)? */
export function isDocumentRequest(request: DocumentRequest): boolean {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false
  const path = (request.url ?? '').split(/[?#]/)[0]
  return path === '/' || path === '/index.html'
}

/** Only a browser's top-level navigation to the document may receive the token. */
export function isTopLevelNavigation(request: DocumentRequest): boolean {
  return header(request, 'sec-fetch-mode') === 'navigate' && header(request, 'sec-fetch-dest') === 'document'
}

export function isLoopbackHost(request: DocumentRequest, port: number): boolean {
  const host = header(request, 'host')
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`
}

/** The token from the API's session file, or null if the file is missing, unsafe or malformed. */
export function readSessionToken(file: string, uid: number | undefined): string | null {
  try {
    const info = lstatSync(file)
    if (!info.isFile()) return null // a symbolic link or anything else is refused
    if ((info.mode & 0o077) !== 0) return null // readable by others: do not trust it
    if (uid !== undefined && info.uid !== uid) return null
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'))
    const token = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>).token : null
    return typeof token === 'string' && TOKEN_PATTERN.test(token) ? token : null
  } catch {
    return null
  }
}

/** Add the token to the document as inert JSON (never executed, so the CSP is unaffected). */
export function injectSession(html: string, token: string): string {
  if (!TOKEN_PATTERN.test(token)) throw new Error('Refusing to inject a malformed token')
  const element = `<script type="application/json" id="${SESSION_ELEMENT_ID}">${JSON.stringify({ token })}</script>`
  return html.includes('</head>') ? html.replace('</head>', `${element}</head>`) : `${element}${html}`
}

export interface BootstrapOptions {
  tokenFile: string
  port: number
  uid: number | undefined
}

/** The document to send for one request: with the token only when every condition holds. */
export function documentFor(request: DocumentRequest, html: string, options: BootstrapOptions): string {
  if (!isTopLevelNavigation(request) || !isLoopbackHost(request, options.port)) return html
  const token = readSessionToken(options.tokenFile, options.uid)
  return token ? injectSession(html, token) : html
}

interface Response {
  statusCode: number
  setHeader: (name: string, value: string) => void
  end: (body?: string) => void
}

function send(response: Response, method: string | undefined, html: string) {
  response.statusCode = 200
  for (const [name, value] of Object.entries(DOCUMENT_HEADERS)) response.setHeader(name, value)
  response.end(method === 'HEAD' ? undefined : html)
}

export function sessionBootstrap(options: { tokenFile: string; uid: number | undefined }): Plugin {
  return {
    name: 'appleecho:session',
    // Middlewares added here run before Vite's own, so the document is always served by us.
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const request = req as unknown as DocumentRequest
        if (!isDocumentRequest(request)) return next()
        const raw = readFileSync(join(server.config.root, 'index.html'), 'utf8')
        server
          .transformIndexHtml(request.url ?? '/', raw)
          .then((html) =>
            send(res as unknown as Response, request.method, documentFor(request, html, { ...options, port: server.config.server.port ?? 5173 })),
          )
          .catch(next)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const request = req as unknown as DocumentRequest
        if (!isDocumentRequest(request)) return next()
        try {
          const html = readFileSync(join(server.config.root, server.config.build.outDir, 'index.html'), 'utf8')
          send(res as unknown as Response, request.method, documentFor(request, html, { ...options, port: server.config.preview.port ?? 4173 }))
        } catch (error) {
          next(error)
        }
      })
    },
  }
}
