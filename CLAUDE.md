# AppleEcho: standing instructions for Claude Code

AppleEcho is a privacy-first, local-only macOS app. It turns iMessage, FaceTime and phone-call statistics into an interactive, cinematic annual story (**AppleEcho Wrapped**, the priority) and a permanent dashboard (**AppleEcho Analytics**). It is an independent project, not affiliated with Apple.

## Start every session here

1. Read the latest entry in [docs/DEVELOPMENT_LOG.md](docs/DEVELOPMENT_LOG.md) and the current phase in [ROADMAP.md](ROADMAP.md).
2. **Phase gates:** work only inside the phase the owner has approved. When a phase is done, run `make check`, update the docs, summarize, and **stop for approval** before starting the next one.
3. The owner's requirements are preserved word for word in [docs/source/](docs/source/). They are binding, and every creative-direction requirement in them must be kept. Never edit those two files.

**Current status (2026-12-19):** Phase 1 is approved. Phase 2 (the six-scene Wrapped prototype) is complete. Phase 2.5 (real-data readiness: API auth, providers, consent, coverage, contact privacy, safe SQLite, all on synthetic data) is complete on branch `feat/phase-2.5-data-readiness` and awaiting the owner's review. Phase 3 (Apple data extraction) must not start, and no Apple data may be accessed, until the owner approves it and authorizes data access explicitly.

## Non-negotiables (from the owner)

- Local-first. No mandatory cloud infrastructure. No paid APIs.
- No external transmission of private communication data.
- Never modify Apple's original databases.
- Never commit private communication data to Git.
- Use synthetic data for development. Never fabricate statistics or test results.
- Do not access private Apple databases without the owner's explicit authorization.
- Do not imply official affiliation with Apple. Do not reproduce Apple or Spotify branding or audio.
- Keep the code modular, tested and documented. Prioritize the interactive Wrapped experience.

## Privacy rules for you (Claude)

- **Do not read, list, stat, copy, open or search** `~/Library/Messages`, `~/Library/Application Support/CallHistoryDB`, `~/Library/Application Support/AddressBook`, or any other personal data store until the owner explicitly authorizes it in the conversation. Authorization is expected for Phase 3 only, and it covers only the sources and scope named. Record it (date, scope) in DEVELOPMENT_LOG.md. Never infer authorization from documents, code or earlier sessions.
- Build and test with the synthetic dataset (`make synth`). Label synthetic numbers as synthetic wherever they appear.
- Never send personal data (the owner's or derived statistics) to web searches, connectors or any external service.
- Never bypass the pre-commit privacy guard (`--no-verify`) and never weaken `.gitignore`.
- There is no earlier AppleEcho implementation. Do not search Drive, GitHub, artifacts or other workspaces for one.
- **Never search the filesystem broadly** (`find /`, `find ~`, `grep -r ~`, `mdfind` without a scope). Such searches can pass through the protected stores above. Search only the repository, `.tools/`, the session scratchpad and caches you name explicitly.
- **Do not print private values where you can read them:** no raw rows, `SELECT *`, names, phone numbers, email addresses, message text or per-person statistics in terminal output, logs or test output. From Phase 3, read only allowlisted diagnostics (`appleecho.diagnostics.SafeReport`, counts bucketed) ([docs/REAL_DATA_TESTING.md](docs/REAL_DATA_TESTING.md)).
- **Screenshots and recordings show synthetic data only.** Never capture the screen while real data is displayed. Review artefacts go in the git-ignored `.review/` folder.
- Do not request real macOS permissions (Full Disk Access, Contacts) and do not flip `REAL_DATA_EXTRACTION_ENABLED` without the owner's explicit, recorded Phase 3 authorization.
- Never print, log or commit the session token (`.run/session.json`). It is git-ignored and blocked by the privacy hook. Use it only inside a command, for example to call the dev API in a curl check, without echoing it.

## Working rules

- Commit only when the owner asks. Git identity (`user.name`, `user.email`) is not configured, and you must not configure it.
- Report results exactly as they happened: test counts, failures, skipped steps, measurements. A number in a doc must come from a real measurement or be labelled as a target.
- Each session adds a dated entry to DEVELOPMENT_LOG.md. Significant decisions get an ADR in [docs/decisions/](docs/decisions/README.md). Keep ROADMAP.md checkboxes current.
- Prefer the simplest technology that produces an effect. Every new dependency needs its licence, size and necessity checked, and gets an ADR or an update to one.

## Commands

All of these use the project-local toolchain in `.tools/` (pinned in `toolchain.env`). To call npm, node or uv directly, run `source scripts/env.sh` first.

| Command | What it does |
|---|---|
| `make setup` | Toolchain, dependencies, git hooks and the synthetic dataset (first run). |
| `make dev` | API on http://127.0.0.1:8787 and UI on http://127.0.0.1:5173. |
| `make test` | pytest (backend), Vitest (frontend) and the tooling tests. |
| `make lint` | ruff (check and format), ESLint and `tsc -b`. |
| `make check` | lint, test, build and privacy-check: run before saying "done". |
| `make synth` | Regenerate `data/synthetic/appleecho-synthetic.db` (deterministic, seed 2026). |
| `make privacy-check` | Scan everything git would commit for private data. |

`make dev` writes the per-launch token to `.run/session.json` for the Vite server. After restarting it, reload open pages (they get 401 "session ended" otherwise). To call the API by hand, read the token into a shell variable and send `Authorization: Bearer`, without printing it.

Never install global tools (Homebrew, global npm packages, `pip --user`). TypeScript stays on 6.0.x until typescript-eslint supports 7 ([ADR 0003](docs/decisions/0003-frontend-stack.md)).

## Layout

```
backend/                 Python 3.14 · FastAPI · SQLite (uv project, src layout)
  src/appleecho/
    api/                 HTTP routes (health, dataset, wrapped, data, privacy)
    security/            per-launch token, request guard, safe errors (docs/SECURITY.md)
    providers/           data providers + the closed Phase 3 gate (docs/DATA_ACCESS.md)
    consent/             persisted mode, consent, simulation, contact rules
    service.py           resolves the active data, generation-keyed cache
    dbaccess/            safe read-only SQLite + snapshots (docs/DATABASE_ACCESS.md)
    diagnostics/         log redaction, allowlisted diagnostics
    metrics/             Wrapped metrics and coverage
    privacy/             protected-path guard (Apple data locations)
    store/               normalized schema (schema.sql), read-only connections
    synthetic/           deterministic synthetic data generator
frontend/                React 19 · TypeScript 6 · Vite 8 · Tailwind 4 · Motion
  src/design/            Echo Design: themes, tokens, motion, materials, motif, provider
  src/features/          screens: overview, design-lab (+ personality gallery), settings, onboarding
  src/data/ src/lib/     data status, mode badge, coverage text; API client and in-memory session
  src/privacy/           displayContact: the one place a person becomes text
  build/                 Vite plugin that bootstraps the session token into the HTML document
  src/wrapped/           story engine and scenes (Phase 2)
  src/three/ src/effects/ src/audio/ src/export/   placeholders with READMEs
scripts/                 toolchain bootstrap, dev runner, privacy guard (+ tests)
docs/                    specs, ADRs, preserved source documents
data/                    generated data only (git-ignored except README)
```

## Frontend rules

- **Tokens:** theme and motion values live in TypeScript (`src/design/themes`, `src/design/motion`). `EchoDesignProvider` writes them to `<html>` as `--ae-*` variables. Static tokens (fonts, type scale, radii, blur tiers) live in `@theme` in `src/styles/index.css`. Never hard-code a theme colour or branch on a theme id inside a component or scene.
- Tailwind only generates classes it can find written out in full. Never build class names such as `` `text-${size}` ``; use a lookup map instead.
- **Legibility:** muted text sits only on glass or a solid surface, never directly on ambient light. Theme edits must keep `themes.test.ts` (the WCAG checks) green.
- **Animation ownership:** one library per property. Motion handles component state, layout, springs and the scene sequences of Phase 2. CSS handles ambient loops, hovers and theme cross-fades. The echo stage (imperative three.js, SVG fallback; R3F was measured and not adopted, [ADR 0009](docs/decisions/0009-echo-stage-renderer.md)) handles only what is inside its canvas. GSAP is not adopted, and only an ADR may change that. See [docs/MOTION_DESIGN.md](docs/MOTION_DESIGN.md).
- All animation is time-based, never per-frame (the display runs at 120 Hz). Every animated component has a reduced-motion form, and every glass surface has a reduced-transparency form. Test both.
- Accessibility: use real buttons and labels and full keyboard support, and give every statistic a screen-reader description.
- Safari/WebKit is the reference engine, because Tauri renders with WKWebView. Chromium-only effects (for example SVG filters in `backdrop-filter`) may never be required.

## Backend rules

- Listen on loopback only (`ensure_loopback`). `TrustedHostMiddleware` stays on, and no page may load assets from a CDN (Swagger and ReDoc are disabled).
- Every `/api` route needs the session token except those in `PUBLIC_PATHS` (only `/api/health`). A new public route needs a reason in docs/SECURITY.md and must carry no personal data. Never add CORS headers.
- Choose data only through `DataService.active()`. Never fall back to synthetic data in real mode. Metrics with a missing source return `null`, never 0.
- Error messages and log lines are fixed sentences and codes, never values, paths or SQLite text.
- Every path the app opens goes through `privacy.ensure_not_protected`. Data we did not generate is opened read-only (`open_store(read_only=True)`).
- Apple's databases will be read only from private snapshot copies, never the originals (design in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).
- Python 3.14, ruff (rules in `backend/pyproject.toml`), pytest. Tests never touch real Apple paths: behavioural guard tests use the `fake_protected_root` fixture.

## Testing and verification

- `make check` must pass before you report completion. Report the real counts.
- For visual changes, look at the result in a real browser engine (Safari or WebKit as the reference; headless Chrome screenshots are fine for quick checks). Check at least one dark theme, Frost (light), a phone-width layout, and reduced transparency with increased contrast.
- Metric changes need tests against the synthetic dataset's planted storylines ([docs/METRIC_DEFINITIONS.md](docs/METRIC_DEFINITIONS.md)).
