# 0010. A per-launch API token, delivered in the HTML document

**Status:** Accepted · **Date:** 2026-12-19 · Fulfils the token requirement in [0001](0001-local-first-loopback.md)

## Context
A loopback server can be reached by every process on the Mac, and websites can aim requests at it. Phase 2's API was unauthenticated, which was acceptable only for synthetic data. Phase 2.5 had to protect every data endpoint before any real data exists. The brief required: no token in URLs, logs, errors, persistent browser storage or production bundles; no unauthenticated discovery endpoint; restricted origins; DNS-rebinding protection; protected state changes.

## Decision
- **Token:** `secrets.token_urlsafe(32)` per API launch, held in memory, compared in constant time, sent as `Authorization: Bearer`. Every `/api` route except `/api/health` requires it (deny by default).
- **Guard (`RequestGuard`):** an `Origin` allowlist (403), refusal of `Sec-Fetch-Site: cross-site` (403), the token check (401), JSON-only state changes (415), security headers, and **no CORS headers at all**. `TrustedHostMiddleware` runs first. `SafeErrors` sanitizes 500s.
- **Bootstrap (development and preview):** the API writes the token to `.run/session.json` (folder 0700, file 0600, atomic, removed at shutdown). A Vite plugin injects it into the HTML document, only for top-level navigations with a loopback `Host` and only from an owner-only regular file. The page reads it once, removes the element, and keeps the token in memory.
- **Packaged app (Phase 8):** native IPC hands the token to the webview, with no file.
- **Log redaction:** a log-record factory redacts the token and identifier patterns from every record.

## Consequences
- Websites, other users and token-less processes cannot read or change data. Same-user malware can still read the token file or browser memory. That is documented as out of scope ([SECURITY.md](../SECURITY.md)).
- A restart invalidates open pages. The UI explains this and offers a reload.
- The frontend build gained a small plugin (`frontend/build/sessionBootstrap.ts`) and an ambient Node type shim instead of adding `@types/node`, so there is no new dependency.
- Tests: 25 backend security test functions, 12 bootstrap tests, plus session and API client tests.

## Alternatives considered
- **A cookie set by the API:** cookies ride along on cross-site requests (CSRF) unless `SameSite` is perfect, and they persist in the browser. Rejected.
- **The token in the URL** (`?token=`): it leaks through history, referrers and logs. Rejected by the brief.
- **A discovery endpoint** (`GET /api/session`): any local process or website (through rebinding) could ask for it. Rejected.
- **`localStorage`/`sessionStorage`:** persistent or readable by any script on the origin. Rejected.
- **Unix domain socket:** a strong option for the packaged app, but browsers cannot `fetch` one. Reconsider in Phase 8 alongside IPC.
