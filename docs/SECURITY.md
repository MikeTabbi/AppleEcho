# Security: the local API, its bootstrap, and the threat model

AppleEcho runs a web UI against a local HTTP API on the user's own Mac. This document covers how that API is protected (Phase 2.5), how the UI gets its credential, which risks remain, and how each protection is tested. Privacy policy lives in [PRIVACY.md](PRIVACY.md). Data-source rules live in [DATA_ACCESS.md](DATA_ACCESS.md).

> **What this does not do.** Loopback authentication stops web pages, other user accounts and processes without the token. It does **not** stop malicious software that already runs as the same macOS user. Such software can read the user's files, including the token file, attach a debugger to the browser, or read Apple's databases itself if it has Full Disk Access. No local web architecture can defend against that, and AppleEcho does not claim to.

## Summary

| Layer | What it does | Where |
|---|---|---|
| Loopback bind | The server refuses to start on anything but `127.0.0.1` or `localhost` | `server.ensure_loopback` |
| Trusted `Host` | Requests whose `Host` is not `127.0.0.1` or `localhost` get 400 (DNS rebinding) | `TrustedHostMiddleware` in `main.py` |
| Origin allowlist | A request carrying an `Origin` outside the four UI origins gets 403 before any route runs | `security/guard.py` (`RequestGuard`) |
| Fetch metadata | `Sec-Fetch-Site: cross-site` gets 403 | `RequestGuard` |
| Per-launch token | Every `/api` route except `/api/health` needs `Authorization: Bearer <token>` | `security/session.py`, `RequestGuard` |
| JSON-only state changes | `PUT`, `POST`, `DELETE` and the rest must be `application/json`, otherwise 415 | `RequestGuard` |
| No CORS | No `Access-Control-Allow-*` header is ever sent, so another site can never read a response | (absence; tested) |
| Security headers | `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: DENY` | `RequestGuard` |
| Sanitized errors | Unexpected exceptions become a 500 with an incident id. Validation errors never echo the input | `SafeErrors`, `api/errors.py` |
| Redacted logs | Every log record is redacted at creation: the token by value, then emails, phone numbers, home-folder paths and Bearer credentials by pattern. Exception messages are dropped | `diagnostics/logging.py`, `diagnostics/redact.py` |

## The per-launch token

- **Created** at each API launch with `secrets.token_urlsafe(32)` (256 bits). It lives in the process's memory and dies with it, so a token from an earlier launch is just a wrong token.
- **Compared** in constant time (`secrets.compare_digest`). Missing, malformed, wrong and stale tokens all get the same `401 {"code": "auth_required"}` with no hint about which.
- **Never** placed in a URL, a query string, a cookie, `localStorage`, `sessionStorage`, a log line, an error message or a production bundle. `SessionToken.__repr__` prints `<redacted>`. Tokens offered in the query string are ignored (tested).
- **Rotation:** a restart rotates it. Pages open from the previous launch then get 401, and the UI says "This page's session has ended. Reload the page to reconnect."

### Unauthenticated endpoints

| Route | Why it is public | What it returns |
|---|---|---|
| `GET /api/health` | Lets `make dev` and the UI tell "API down" from "not authorized" | `{"status": "ok", "version": …}`. No paths, counts, mode, consent or personal data |

Any other route, present or future, is protected by default: the guard protects everything under `/api` unless it is in `PUBLIC_PATHS`. A test enumerates every registered route and asserts it returns 401 without the token.

## Bootstrap: how the UI gets the token

Requirements: no unauthenticated discovery endpoint, no token in a URL, nothing persisted in the browser, and nothing in the production bundle.

**Development and preview (`make dev`, `vite preview`).**

1. At startup the API writes `.run/session.json` (`APPLEECHO_RUNTIME_DIR` overrides the folder). The folder is created with mode 0700, and an existing one is tightened to 0700. A symlinked folder, or one owned by another user, is refused. The file is written atomically (`O_EXCL | O_NOFOLLOW`, mode 0600, then `rename`). At shutdown the file is removed, but only if it still holds this launch's token.
2. The Vite plugin `frontend/build/sessionBootstrap.ts` serves the HTML document. It injects the token only when **all** of these hold:
   - the request is `GET` or `HEAD` for `/` or `/index.html`;
   - it is a top-level navigation (`Sec-Fetch-Mode: navigate` and `Sec-Fetch-Dest: document`), so not a `fetch`, an iframe, or an `<img>`/`<script>` include;
   - the `Host` is a loopback name on the expected port;
   - the token file is a regular file (not a symlink), mode `0600` or stricter, owned by the current uid, with a token-shaped value.
3. The token goes into an inert `<script type="application/json" id="appleecho-session">` element. The document is served with `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` and `frame-ancestors 'none'`.
4. On first use, `src/lib/session.ts` reads the element, **removes it from the DOM**, and keeps the token in a module closure. `fetch` sends it as a header with `credentials: 'omit'` and `cache: 'no-store'`.
5. `cors: false` is set on both Vite servers, so another origin cannot read the document even if it tried.

If any check fails, the page loads without a session and shows "No session". It never falls back to a discovery request.

**Packaged app (Phase 8, planned).** The native shell launches the backend, receives the token over a pipe, and hands it to the webview over native IPC. There is no token file and no HTTP discovery. That work is part of Phase 8's security review.

## Why each browser attack fails

| Attack | Outcome |
|---|---|
| A website `fetch`es `http://127.0.0.1:8787/api/...` | The browser sends `Origin: https://evil.example`, so 403. Even without the guard, no CORS header means the page cannot read the response, and it has no token |
| A website posts a form, a "simple" cross-origin request with no preflight, to a state-changing route | 403 on the `Origin` check before any route runs. It would also fail on the token and the JSON content type |
| DNS rebinding (`evil.example` resolves to 127.0.0.1) | `Host: evil.example`, so 400 |
| A website frames or fetches the Vite page to scrape the token | `fetch` and iframes are not top-level navigations, so no token is injected. `frame-ancestors 'none'` and `X-Frame-Options: DENY` block framing. CORS is off |
| A website opens the Vite page in a new tab | The token sits in that tab's document, which another origin cannot read (same-origin policy) |
| A stale tab from a previous launch | 401, and the UI asks for a reload |
| Another macOS user on the same Mac | Cannot read `.run/` (0700) or the token file (0600). Without the token, 401 |
| A local process without the token (for example, one without Full Disk Access trying to borrow AppleEcho's) | 401 |
| A proxy or tunnel exposing the port | The `Host` check rejects foreign host names. Exposing loopback services through a tunnel is out of scope and documented as unsafe |

## Threat model

**Assets.** The user's communication metadata, and in later phases optional message text. Statistics derived from it. Consent and contact-privacy choices. The session token.

| Actor | Goal | Mitigations | Residual risk |
|---|---|---|---|
| A website in the user's browser | Read statistics, or change consent and mode | Origin, fetch-metadata, Host and token checks; no CORS; JSON-only writes | Browser bugs. Mitigated by defence in depth: each layer alone blocks the common attacks |
| Other local processes, same user | Read data through the API | Token required | **Not defended** if they read `.run/session.json` or browser memory. Same-user malware is out of scope (see the note at the top) |
| Other local users | Read data through the API or files | Token; 0700/0600 runtime files; state under `data/` | Admin users can read everything |
| The developer or an AI assistant, by mistake | Commit data, print private values, open live Apple databases | Path guard; read-only connections; privacy hook; redacted logs; allowlisted diagnostics; written rules in CLAUDE.md and PRIVACY.md | Human error. The rules and hooks reduce it but cannot remove it |
| A crafted database (Phase 3 inputs) | Run code or write through SQLite | `mode=ro`, `query_only`, an authorizer, `DEFENSIVE`, `trusted_schema=OFF`, no extension loading ([DATABASE_ACCESS.md](DATABASE_ACCESS.md)) | SQLite parser bugs |
| Viewers of an export | Learn about third parties | Exports default to anonymous labels, and hidden people stay hidden ([CONTACT_PRIVACY.md](CONTACT_PRIVACY.md)) | The user can choose to show names |
| Misleading output | A wrong statistic presented as fact | Coverage model; missing is never zero; synthetic always labelled ([DATA_COVERAGE.md](DATA_COVERAGE.md)) | Undetectable gaps in real data. Completeness is reported as "unknown" |

## Tests

Backend, `backend/tests/test_security.py` (25 test functions): token strength and uniqueness; constant-time matching; redacted `repr`; valid, missing, wrong, malformed and previous-launch tokens; query-string tokens ignored; `/api/health` is the only public route and reveals nothing personal; every other route needs the token; state changes need the token and JSON; untrusted origins refused even with a token; cross-site fetch metadata refused; preflights never get CORS permission; Host validation runs first; security headers on every response; sanitized 500s and validation errors; no token or identifier in log output; token file private, withdrawn at shutdown, loose folder tightened, symlinked folder refused.

Frontend: `build/sessionBootstrap.test.ts` (12: injection rules, file-permission checks, malformed tokens, headers), `src/lib/session.test.ts` (4: read once, element removed, no storage writes), `src/lib/api.test.ts` (header use, `credentials: 'omit'`, 401 handling).

Live check (2026-12-19, `make dev`): `.run` was `drwx------` and `session.json` was `-rw-------`. Without a token: 401. With `Origin: https://evil.example`: 403. With `Host: evil.example`: 400. A `PUT` with `text/plain`: 415. No `Access-Control-Allow-*` header in any response. The Vite page injected the token only for top-level navigations. In WebKit the session element was gone from the DOM after load.
