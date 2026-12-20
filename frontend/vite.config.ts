/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { join, resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

import { sessionBootstrap } from './build/sessionBootstrap.ts'

/** Where the API publishes its per-launch token (backend/src/appleecho/config.py). */
const RUNTIME_DIR = process.env.APPLEECHO_RUNTIME_DIR ?? resolve(process.cwd(), '..', '.run')

/**
 * Production Content-Security-Policy. The built app may only talk to its own origin: no CDNs,
 * no analytics, no remote fonts. (Dev mode skips it because Vite's HMR needs inline scripts.)
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

function contentSecurityPolicy(): Plugin {
  return {
    name: 'appleecho:csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
        injectTo: 'head-prepend',
      },
    ],
  }
}

// AppleEcho runs entirely on this Mac: the dev server listens on loopback only and proxies /api
// to the local FastAPI backend, so the browser never makes a cross-origin request.
// CORS is off on both servers (Vite's default would let other localhost origins read responses,
// including the document that carries the session token). Vite's default `allowedHosts` check
// stays on, which refuses DNS-rebinding requests (docs/SECURITY.md).
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    contentSecurityPolicy(),
    sessionBootstrap({ tokenFile: join(RUNTIME_DIR, 'session.json'), uid: process.getuid?.() }),
  ],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    cors: false,
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
    cors: false,
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  build: { sourcemap: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
    unstubGlobals: true,
    // Serve the real stylesheet to tests that read it (tokens.test.ts); other CSS stays stubbed.
    css: { include: [/src\/styles\/index\.css/] },
  },
})
