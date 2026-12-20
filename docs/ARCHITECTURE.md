# Architecture

Status: describes the system as built through Phase 2.5 (2026-12-19). Sections marked *Planned* are designs for later phases and will be revised as they are validated.

## At a glance

```
 ┌──────────────────────────── the user's Mac (nothing leaves it) ─────────────────────────────┐
 │                                                                                              │
 │  Browser / WKWebView                         Python backend (uv venv)                        │
 │  ┌───────────────────────────┐   /api/*      ┌──────────────────────────────────────────┐    │
 │  │ React UI (Vite build)     │ ────────────▶ │ FastAPI app (127.0.0.1:8787 only)        │    │
 │  │  Echo Design system       │   JSON        │  TrustedHost · privacy guard · routers   │    │
 │  │  Design Lab (Phase 1)     │ ◀──────────── │                                          │    │
 │  │  Wrapped · Dashboard      │               │  store/  normalized SQLite (read-only)   │    │
 │  └───────────────────────────┘               │  synthetic/  deterministic generator     │    │
 │                                              │  importers/  (Phase 4, from snapshots)   │    │
 │                                              └────────────────────┬─────────────────────┘    │
 │                                                                   │ reads                    │
 │                         data/synthetic/appleecho-synthetic.db ◀───┤ (today)                  │
 │                         private snapshot copies (Phase 3+) ◀──────┘ never Apple's originals  │
 └──────────────────────────────────────────────────────────────────────────────────────────────┘
```

Two processes, one machine. The UI talks to the backend only through `/api`, and the backend reads only files AppleEcho generated or private copies it made. Nothing in the system calls the internet.

## Runtime topology

| Process | Address | Started by | Notes |
|---|---|---|---|
| FastAPI (uvicorn) | `127.0.0.1:8787` | `make dev-backend` or `python -m appleecho.server` | Refuses any non-loopback bind (`ensure_loopback`). |
| Vite dev server | `127.0.0.1:5173` | `make dev-frontend` | Proxies `/api` to 8787. `strictPort`. |
| Vite preview (production build) | `127.0.0.1:4173` | `npm run preview` | Same proxy; serves `dist/` with the CSP. |

`make dev` runs the API and the dev server together. Configuration comes from environment variables read by `appleecho.config.Settings.from_env()`:

| Variable | Default | Meaning |
|---|---|---|
| `APPLEECHO_HOST` | `127.0.0.1` | Bind address; only `127.0.0.1` or `localhost` is accepted. |
| `APPLEECHO_PORT` | `8787` | Bind port. |
| `APPLEECHO_DATASET` | `data/synthetic/appleecho-synthetic.db` | Store to serve; checked by the privacy guard. |
| `APPLEECHO_RELOAD` | off | Auto-reload for development. |
| `APPLEECHO_RUNTIME_DIR` | `.run/` | Where the API publishes the per-launch session token for the UI server (0700/0600). Also read by `vite.config.ts`. |
| `APPLEECHO_STATE_DIR` | `data/state/` | Where consent, data mode and contact rules persist (0700/0600). |

## Backend (`backend/`)

Python 3.14 managed by uv (`pyproject.toml`, `uv.lock`), src layout, package `appleecho`.

| Module | Responsibility |
|---|---|
| `config.py` | Settings, repository paths, loopback and trusted-host constants. |
| `server.py` | Entry point. Validates the bind host, then runs uvicorn with `server_header=False`. |
| `main.py` | `create_app()` factory. Checks the dataset path with the guard, disables Swagger/ReDoc (they load CDN assets), serves `/api/openapi.json` locally, and adds `TrustedHostMiddleware`. |
| `api/health.py` | `GET /api/health` returns `{status, version}`. |
| `api/dataset.py` | `GET /api/dataset` returns provenance and counts (`DatasetInfo`), or 503 with "run `make synth`" if there is no dataset. |
| `privacy/guards.py` | `ensure_not_protected(path)`: refuses Apple's data locations, checked lexically (case- and Unicode-insensitive) and again after resolving symlinks. |
| `store/` | The normalized schema (`schema.sql`, version 1), `open_store(path, read_only=True)` (SQLite `mode=ro` URI, foreign keys on), and the `DatasetInfo` reader. |
| `synthetic/` | Deterministic generator, fictional fixtures, an atomic writer (`.partial` then `os.replace`), and the CLI (`python -m appleecho.synthetic`). `personas.py` builds the eight personality-gallery personas, and `export_fixtures.py` writes the frontend fixtures. |
| `security/` (2.5) | `SessionToken` (per-launch, constant-time), token file publish and withdraw, `RequestGuard` (origin, fetch metadata, token, JSON writes, headers), `SafeErrors`. See [SECURITY.md](SECURITY.md). |
| `providers/` (2.5) | The `DataProvider` contract, `SyntheticDataProvider`, Apple placeholders, and the `REAL_DATA_EXTRACTION_ENABLED` gate. See [DATA_ACCESS.md](DATA_ACCESS.md). |
| `consent/` (2.5) | `PersistedState` (mode, consent, simulation, preview, contact rules), the private atomic `StateStore`, and versioned source explanations. |
| `service.py` (2.5) | `DataService`: resolves state and probes into source states, at most one provider, and a generation key. Owns the result cache. |
| `dbaccess/` (2.5) | Safe read-only SQLite for databases AppleEcho did not create, plus backup-API snapshots. See [DATABASE_ACCESS.md](DATABASE_ACCESS.md). |
| `diagnostics/` (2.5) | Log redaction, safe tracebacks, allowlisted and bucketed diagnostics. |
| `metrics/` | Wrapped metrics (`wrapped.py`), coverage (`coverage.py`), text helpers. Payloads are null-safe and rule-aware. |
| `api/` | `health`, `dataset`, `wrapped`, `data` (status, sources, mode, consent, simulation, preview, onboarding, clear), and `privacy` (contact rules), with shared deps and errors. |

### The normalized store

Every source (synthetic today, Apple snapshots later) is imported into one schema, so analytics never depend on Apple's internal formats:

- `dataset_meta(key, value)`: provenance (source, generator, seed, fingerprint, years, timezone).
- `contacts`, `handles(kind phone|email, value)`: people and their addresses.
- `conversations(kind direct|group)` and `conversation_participants`.
- `messages`: `is_from_me`, `sender_contact_id` (NULL exactly when the message is from me, enforced by a CHECK), `sent_utc` (epoch seconds), `sent_local` (ISO 8601 with offset), `service` (iMessage, SMS or RCS), `body` (stored only with text-analytics consent once real data exists), `has_attachment`.
- `calls`: `kind` (facetime_video, facetime_audio or phone), direction, `answered`, `started_utc`, `started_local`, `duration_seconds` (0 when unanswered, enforced by a CHECK); `contact_id` is NULL for unknown callers.

Both UTC and local wall-clock time are stored, so "the night of 31 December" and day-based streaks are computed in the user's own time, unaffected by daylight-saving changes.

## Frontend (`frontend/`)

React 19, TypeScript 6 (strict, `noUncheckedIndexedAccess`), Vite 8, Tailwind CSS 4, Motion 15 and Lucide icons. Fonts are bundled locally (OFL-1.1); none come from a CDN.

| Path | Responsibility |
|---|---|
| `src/design/` | Echo Design (see [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)): themes, legibility model, colour maths, type and layer tokens, motion tokens, materials (`GlassSurface`, `GlassButton`, `SegmentedControl`), the `EchoMark` motif, ambient background, and `EchoDesignProvider`. |
| `src/features/design-lab/` | The Phase 1 screen: a review surface for every token and component, with live contrast ratios and data provenance. Phase 2.5 added the personality gallery (all eight environments on dedicated synthetic personas). Lazy-loaded. |
| `src/lib/` | The typed API client (`api.ts`: Bearer header, `credentials: 'omit'`, `ApiError` with `sessionExpired`), `session.ts` (reads the bootstrapped token once and keeps it in memory), and `useDataset`. |
| `src/data/` (2.5) | `DataStatusProvider` (mode, sources, generation), `DataModeBadge`, coverage text and `CoverageDetails`. |
| `src/features/settings/` (2.5) | Data & privacy (`#/settings`) and the simulated onboarding (`#/onboarding`), both lazy-loaded. |
| `src/privacy/contacts.ts` (2.5) | `displayContact`: the single place a person becomes text ([CONTACT_PRIVACY.md](CONTACT_PRIVACY.md)). |
| `src/preferences/` (2.5) | Non-data preferences: contact display mode and single-key shortcuts. |
| `build/sessionBootstrap.ts` (2.5) | Vite plugin that injects the session token into the HTML document for top-level navigations only. |
| `src/wrapped/`, `src/three/`, `src/effects/`, `src/audio/`, `src/export/` | Folders for Phase 2 and later, each with a README describing its contract. |
| `src/styles/index.css` | Tailwind entry: registered `@property` colours, static `@theme` tokens, mappings from colour utilities to runtime variables, and component classes. |

**Theme delivery:** `EchoDesignProvider` resolves the theme and the accessibility preferences (system, on or off for each) and writes `--ae-*` CSS variables and `data-*` attributes on `<html>`. It also wraps the app in Motion's `MotionConfig` so reduced motion reaches every animation ([ADR 0008](decisions/0008-theme-tokens-as-css-variables.md)).

**Production hardening:** a build-only Vite plugin injects a Content-Security-Policy meta tag: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`. `'unsafe-inline'` is limited to styles, because Motion animates inline styles. Phase 1 verified that the production build runs with no CSP violations.

## Security model

| Threat | Control (implemented) |
|---|---|
| Another device on the network reads the API | The server binds to loopback only; any other host is refused at startup. |
| A website reaches the local API through DNS rebinding | `TrustedHostMiddleware` accepts only `Host: 127.0.0.1` or `localhost` (verified: a forged host returns 400). |
| UI pages leak data or load hostile code | No CDN assets anywhere; the production CSP blocks third-party script, frames, forms and outbound requests. |
| Code accidentally opens Apple's live databases | `ensure_not_protected` on every path the app opens: the dataset, the writer and the store. Tests use a fake protected root, never the real one. |
| Writing to data we did not create | Read-only SQLite connections (`mode=ro`); the synthetic writer refuses to overwrite without `--force`. |
| Communication data committed to Git | `.gitignore` plus the pre-commit hook `scripts/privacy_check.py`, which blocks data paths and patterns, any SQLite file by header, and files over 5 MB. |
| A website calls the API cross-origin | `RequestGuard`: origin allowlist (403), `Sec-Fetch-Site: cross-site` refused, JSON-only writes; no CORS headers (Phase 2.5). |
| Other local programs querying the API | A per-launch token on every `/api` route except `/api/health`, bootstrapped through the HTML document (Phase 2.5, [SECURITY.md](SECURITY.md)). Same-user malware is out of scope. |
| Synthetic data shown as real, or the other way round | Providers refuse stores labelled with the other mode. Real mode never falls back to synthetic. Results are keyed by generation ([DATA_ACCESS.md](DATA_ACCESS.md)). |

## Apple data access (Planned, Phase 3: needs authorization)

Nothing in this section has been executed. **No Apple data location has been opened, listed or inspected.** The points below are a plan and hypotheses drawn from public knowledge of macOS. Phase 3 must validate each one on the owner's Mac, and only after the owner authorizes access.

**Sources.** Messages: `~/Library/Messages/chat.db` (SQLite in WAL mode, with `-wal` and `-shm` companion files). Calls: `~/Library/Application Support/CallHistoryDB/CallHistory.storedata` (a Core Data SQLite store). Contacts: the Contacts framework (`CNContactStore`) with the user's permission, rather than reading the AddressBook database files.

**Phase 2.5 update.** The snapshot step is now designed around SQLite's online backup API from a read-only connection (`dbaccess.snapshot`). That gives a transactionally consistent copy, including committed WAL content, rather than copying the three files separately. The steps below remain the outline. See [DATABASE_ACCESS.md](DATABASE_ACCESS.md) and [PHASE_3_PLAN.md](PHASE_3_PLAN.md).

**Snapshot procedure (proposed).**
1. Copy the database and its `-wal` and `-shm` files together into a private folder outside the repository (`~/Library/Application Support/AppleEcho/snapshots/<timestamp>/`, mode 0700).
2. Record the size, modification time and SHA-256 of the originals before and after copying, and fail if they changed during the copy.
3. Open only the copy, read-only, and run `PRAGMA integrity_check`. Import into the normalized store.
4. Delete the snapshot after import unless the user chooses to keep it.

An alternative to weigh with the owner is an **owner-made snapshot**, where the owner copies the files in Finder. Then neither the terminal nor the development tools need Full Disk Access.

**Permissions.** Reading `~/Library/Messages` needs Full Disk Access for the reading process. In development that means granting it to a terminal or IDE, which is a broad grant. In a packaged app, the grant goes to AppleEcho alone. Contacts use the standard permission prompt (`NSContactsUsageDescription`).

**Hypotheses to validate.** Timestamps count from Apple's reference date (2001-01-01 UTC), possibly in nanoseconds in `chat.db`. Message text may sit in the `attributedBody` blob instead of `text` on recent macOS versions. Reactions (tapbacks), edits, unsent messages and group events are separate rows that must not count as messages. Messages in iCloud and device storage settings can make the local history incomplete, so **coverage reporting is mandatory**. In the call history, FaceTime and phone calls, direction, answered state and duration must be separable.

## Rendering strategy

The simplest technology that produces each effect wins (details in [WRAPPED_ARCHITECTURE.md](WRAPPED_ARCHITECTURE.md)):

| Layer | Technology | Used for |
|---|---|---|
| Text, numbers, controls | DOM, CSS, Motion | Everything that must be crisp, selectable, accessible and translatable. |
| Glass | CSS `backdrop-filter`, gradients, borders, shadows | Controls and panels (Phase 1). |
| Motif, morphs, clocks | SVG with Motion | The echo motif, shape morphs, clock faces, progress. |
| Ambient light | CSS gradients with GPU-friendly transforms | Slowly drifting environmental light (Phase 1). |
| Particles | Canvas 2D, or instancing on the shared WebGL canvas | Bubble assembly and dispersion (Phase 2). |
| True 3D, refraction | One persistent React Three Fiber canvas, lazy-loaded | Floating glass objects and refraction, if they earn their cost (Phase 2 decision). |
| Exports | Dedicated compositions at fixed sizes | PNG cards (Phase 6). Never DOM screenshots. |

**Reference engine:** Tauri renders with WKWebView, so Safari/WebKit is the target. Some glass techniques (SVG displacement filters inside `backdrop-filter`) work only in Chromium. Any refraction AppleEcho needs must therefore come from WebGL or be faked with layered gradients ([ADR 0006](decisions/0006-css-glass-and-its-limits.md)).

## Packaging evaluation

Decision deferred to Phase 8. Current findings:

| Option | For | Against |
|---|---|---|
| **Tauri 2** (WKWebView) | Small bundles (uses the system WebKit); sidecar support for the Python backend; native IPC could replace loopback HTTP; signing and notarization supported. | Needs Rust (not installed); Python must ship as a signed sidecar (frozen app or bundled runtime); WebKit-only rendering. |
| **SwiftUI host** with WKWebView | Genuine Liquid Glass for window chrome and controls through SwiftUI's native APIs on macOS 26; native Contacts and file access; the data layer could move to Swift and drop Python from the shipped app. | Needs full Xcode (only the Command Line Tools are installed); two UI technologies to maintain. |
| **Electron** | Chromium everywhere (Chromium-only effects would work). | Ships a whole browser: larger download and memory; least native feel. Not preferred. |

The **native SwiftUI Liquid Glass** option keeps the web experience while giving AppleEcho's window chrome Apple's real material, the only way to get it. Our CSS glass is an evocation, not a reproduction.

## Testing strategy

| Layer | Tooling | Today |
|---|---|---|
| Backend units and API | pytest, Starlette TestClient (httpx2) | 44 tests: guards, generator storylines, store, API. |
| Frontend units and components | Vitest, jsdom, Testing Library | 71 tests: colour maths, WCAG checks for all themes, CSS↔TS token parity, components, provider, Design Lab, API client. |
| Repository tooling | pytest | 25 tests: privacy hook against a temporary repo, `.gitignore` coverage. |
| Static checks | ruff, ESLint (with react-hooks rules), `tsc -b` | All clean. |
| Visual | Headless Chrome screenshots over the DevTools protocol; Safari for reference | Six themes, phone width, accessibility modes, production build under CSP. |

## Known constraints

- **CSS glass is an approximation** of Apple's Liquid Glass: no true refraction or lensing in WebKit, and no per-pixel adaptive tinting.
- **`backdrop-filter` costs GPU time**, which grows with blurred area and the number of layers. Glass is used sparingly and never animates its blur radius ([PERFORMANCE.md](PERFORMANCE.md)).
- **The local API is reachable by local processes.** A per-launch token is required before real data is served (Phase 3).
- **Full Disk Access** is coarse-grained: macOS has no narrower permission for Messages.
- **History coverage depends on the device.** AppleEcho reports what it can see; it cannot recover messages that are not on this Mac.
