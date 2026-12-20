# Privacy

AppleEcho handles some of the most personal data a computer holds: who someone talks to, when, and for how long. Its privacy rules are requirements, not settings. This document lists what the rules are, how they are enforced today, and what is planned before real data is ever touched.

## Commitments

1. **Local only.** All processing happens on the user's Mac. No cloud services, accounts, telemetry, analytics SDKs or paid APIs.
2. **No transmission.** Communication data, and statistics derived from it, are never sent anywhere. That includes crash reports, search queries and AI tools used during development.
3. **Apple's databases are never modified.** AppleEcho reads private, read-only copies, never the originals.
4. **Explicit authorization.** No real communication record is accessed until the owner explicitly authorizes it (Phase 3), for the named sources only.
5. **Nothing private in Git.** Ignore rules, plus a pre-commit hook that inspects file contents, keep data out of the repository.
6. **Private by default when sharing.** Exports hide contact names, phone numbers, email addresses and message content unless the user chooses otherwise in a privacy preview. Nothing is posted or shared automatically.
7. **Honest numbers.** No fabricated statistics. Synthetic data is labelled as synthetic everywhere it appears.

## Authorization record

| Date | Source | Scope | Granted by |
|---|---|---|---|
| — | — | **No access has been authorized.** All development so far uses synthetic data only. | — |

When the owner authorizes access in Phase 3, the date, sources and scope are added here and in the [development log](DEVELOPMENT_LOG.md).

## Data classes

| Class | Examples | Where it may live | Leaves the Mac? |
|---|---|---|---|
| Synthetic data | `data/synthetic/appleecho-synthetic.db` | `data/` (git-ignored; regenerate it with `make synth`) | Never needed, though harmless |
| Apple source data | `chat.db`, `CallHistory.storedata`, Contacts | Apple's own locations, read only through snapshot copies | **Never** |
| Snapshots | Private copies of Apple databases | `~/Library/Application Support/AppleEcho/snapshots/` (mode 0700, outside the repo), deleted after import by default | **Never** |
| Normalized store | Contacts, handles, messages, calls in AppleEcho's schema | AppleEcho's application-support folder | **Never** |
| Derived statistics | Counts, durations, streaks, archetypes | Memory and the store; on screen | Only inside an export the user creates and saves |
| Message content | Text, emoji, attachments | Not stored unless the user enables text analytics | **Never** |
| Display preferences | Theme, accessibility overrides, contact display mode, shortcut setting | Browser `localStorage` keys `appleecho.design.v1` and `appleecho.preferences.v1` | No |
| App state | Data mode, per-source consent, simulated conditions, contact rules (by internal contact id) | `data/state/state.json` (git-ignored; folder 0700, file 0600) | No |
| Session token | The per-launch API credential | Process memory; `.run/session.json` (git-ignored; 0700/0600) while the dev API runs; page memory | No |

Browser storage holds display preferences only. Communication data and the session token are never written to `localStorage`, `sessionStorage`, `IndexedDB` or cookies.

## Controls implemented (Phase 1)

| Control | Where | Verified by |
|---|---|---|
| Protected-path guard: refuses `~/Library/Messages`, `~/Library/Application Support/CallHistoryDB` and `~/Library/Application Support/AddressBook`, lexically and after resolving symlinks, case- and Unicode-insensitively | `backend/src/appleecho/privacy/guards.py`; used by the app factory, API, store and writer | `test_privacy_guards.py` (behavioural tests use a fake root, so a broken guard can never touch real data) |
| Read-only database access (`mode=ro`) | `store.open_store` | `test_store.py` |
| Loopback-only server; any other bind is refused at startup | `server.ensure_loopback` | `test_api.py`; checked by hand: binding to `0.0.0.0` was refused |
| Trusted `Host` header (DNS-rebinding defence) | `TrustedHostMiddleware` | `test_api.py`; checked by hand: a forged host returned 400 |
| No CDN or remote assets; local fonts; Swagger and ReDoc disabled | `main.py`, `index.html`, font packages | `test_api.py` (`/docs` returns 404) |
| Content-Security-Policy in production builds | `vite.config.ts` | Production build run with no CSP violations |
| Synthetic provenance badge on every screen that shows data | `ProvenanceBadge` (replaced in Phase 2.5 by `DataModeBadge`) | `DesignLab.test.tsx` |
| Git ignore rules for databases, contact cards, exports, snapshots and secrets | `.gitignore` | `scripts/tests/test_privacy_check.py` |
| Pre-commit guard: blocks data paths and patterns, **any SQLite file by its header** (whatever its name), and files over 5 MB | `scripts/privacy_check.py`, `.githooks/pre-commit` | `scripts/tests/test_privacy_check.py` (with a temporary repo) |

Run `make privacy-check` at any time to scan everything git would commit.

## Controls added in Phase 2 (2026-12-19)

| Control | Where | Verified by |
|---|---|---|
| `GET /api/wrapped/{year}` opens the store read-only through the protected-path guard, refuses years outside 1970 to 2100, and serves only the synthetic dataset in this phase | `backend/src/appleecho/api/wrapped.py` | `test_api.py` |
| Wrapped shows "Synthetic" in the player and a fictional-data note on the opening | `WrappedPlayer.tsx`, `EchoBegins.tsx` | Screenshots; `provenance.is_synthetic` comes from the dataset |
| Export preview replaces names with "Contact A/B" by default. It is labelled "Preview only" and writes no file | `YearInNumbers.tsx` | `WrappedPlayer.test.tsx` |
| Test fixtures are saved synthetic API output (fictional people only), kept equal to the metric functions by a test | `frontend/src/wrapped/test/*.synthetic.json` | `test_metrics_wrapped.py`; `make privacy-check` |
| No new network destinations: three.js and all assets are bundled locally; the production CSP is unchanged | `vite.config.ts` | Production build |

**Phase 2 data access:** none. Development used only `data/synthetic/appleecho-synthetic.db`. No Apple database, Contacts or call-history location was read, listed or opened.

## Controls added in Phase 2.5 (2026-12-19)

| Control | Where | Verified by |
|---|---|---|
| Per-launch API token on every `/api` route except `/api/health`; origin allowlist; cross-site refusal; JSON-only state changes; no CORS; security headers | `security/`, `main.py` ([SECURITY.md](SECURITY.md)) | `test_security.py` (25); live curl checks |
| Token bootstrap through the HTML document only (top-level navigation, loopback host, owner-only file); removed from the DOM after reading; never stored | `frontend/build/sessionBootstrap.ts`, `src/lib/session.ts` | `sessionBootstrap.test.ts` (12), `session.test.ts` (4); WebKit check |
| Data providers with a closed phase gate; real mode never falls back to synthetic; mode always visible; caches keyed by generation | `providers/`, `service.py`, `DataModeBadge` ([DATA_ACCESS.md](DATA_ACCESS.md)) | `test_providers.py` (21), `WrappedRoute.test.tsx` |
| Per-source, versioned application consent (content off by default); simulated OS permissions; withdraw all; clear generated data | `consent/`, `api/data.py`, Settings, Onboarding | `test_data_api.py`, `Settings.test.tsx` |
| Safe SQLite access for databases AppleEcho did not create | `dbaccess/` ([DATABASE_ACCESS.md](DATABASE_ACCESS.md)) | `test_dbaccess.py` (22) |
| Redacted logs, sanitized errors, allowlisted and bucketed diagnostics | `diagnostics/` ([REAL_DATA_TESTING.md](REAL_DATA_TESTING.md)) | `test_diagnostics.py`, `test_security.py` |
| Coverage model: missing is never zero; completeness unknown for real data | `metrics/coverage.py` ([DATA_COVERAGE.md](DATA_COVERAGE.md)) | `test_coverage_and_scope.py`, `coverage.test.ts` |
| Contact privacy: display modes plus API-enforced rules; exports default to anonymous | `privacy/contacts.ts`, `metrics/wrapped.py` ([CONTACT_PRIVACY.md](CONTACT_PRIVACY.md)) | `contacts.test.ts`, `test_coverage_and_scope.py`, `WrappedPlayer.test.tsx` |
| `.run/` (token) and `.review/` (screenshots) are git-ignored and blocked by the pre-commit guard | `.gitignore`, `scripts/privacy_check.py` | `test_privacy_check.py` |

**Phase 2.5 data access:** no Apple database, Contacts store or call-history location was read, listed or opened by AppleEcho code. One development-process incident is recorded in the [development log](DEVELOPMENT_LOG.md): a filesystem-wide `find` for a tool directory was run by the assistant and stopped. It matched directory names only and read no file contents.

## Controls planned (before real data is served)

- **Per-launch API token:** done in Phase 2.5 (see above). The packaged app (Phase 8) replaces the token file with native IPC.
- **Snapshot hygiene:** copies made in a 0700 folder, originals verified unchanged by checksum, snapshots deleted after import by default, and a "Delete all AppleEcho data" command.
- **Text analytics consent** (the consent model exists in Phase 2.5; the importer does not): message bodies are read only if the user turns on text analytics (emoji, message length, laughter). Without consent the importer skips `text` and `attributedBody` entirely, and the scenes that need them are skipped.
- **Export privacy preview:** before saving, the user sees the exact image. Names become initials or "Contact A", and phone numbers, email addresses and message text are hidden, until the user chooses otherwise for that export.
- **Logging rules:** never log message content, names, phone numbers or email addresses. API paths carry only internal ids. Development access logs stay on the Mac.
- **Clear permission messaging** (explanations written in Phase 2.5, still to be confirmed against real macOS behaviour): explain why Full Disk Access and the Contacts permission are needed, what is read, and how to revoke access.

## Contact privacy

Display modes (full name, first name, initials, anonymous) change how a visible person is written. Privacy rules (hide name, hide identity, exclude from rankings, exclude entirely) change what the API sends. Exports start anonymous. Details: [CONTACT_PRIVACY.md](CONTACT_PRIVACY.md).

## Rules for development (including AI assistants)

- Work with the synthetic dataset. Real data may be used only after explicit authorization, and only on the owner's Mac.
- Never paste real messages, names, numbers or statistics into web searches, issue trackers, chats or AI tools.
- Never commit anything from `data/`, `exports/` or `snapshots/`, and never bypass the hook with `--no-verify`.
- Never print raw rows, identifiers, message text or per-person statistics where an assistant can read them. Share only allowlisted diagnostics (`SafeReport`) ([REAL_DATA_TESTING.md](REAL_DATA_TESTING.md)).
- Never take screenshots or recordings while real data is displayed. Visual review uses synthetic data only, and artefacts go in the git-ignored `.review/` folder.
- Never run filesystem-wide searches (`find /`, `grep -r ~`). They can pass through protected Apple stores. Search the repository, `.tools/` and named caches only.
- Never request real macOS permissions (Full Disk Access, Contacts) before Phase 3 is authorized.
- Write tests with fictional data. Fixtures that mirror Apple's schemas contain synthetic values only. Phone numbers use the fictional 555-0100 to 555-0199 range, and email addresses use `example.com`, `.org` and `.net`.

## Threat model (summary)

The full threat model, including residual risks, is in [SECURITY.md](SECURITY.md#threat-model).

| Actor | Risk | Mitigation |
|---|---|---|
| Websites in the user's browser | Read the local API through DNS rebinding or cross-origin requests | Trusted-host checks; origin allowlist; no CORS allowances; per-launch token |
| Other local programs | Query the API, or read AppleEcho's store or snapshots | Token; 0700 folders; snapshots deleted by default. Same-user malware that reads the token file is out of scope |
| The developer, by mistake | Commit data, or open live databases | Ignore rules, a content-aware hook, the path guard, read-only connections |
| People seeing exports | Learn about third parties in the user's conversations | Private-by-default exports, privacy preview, no automatic sharing |
| Misleading output | A fabricated or misread statistic | Written metric definitions, tests, coverage reporting, synthetic labelling |
