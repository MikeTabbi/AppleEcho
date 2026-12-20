# AppleEcho roadmap

Eight phases. **Every phase ends at an approval gate:** the work is tested, the docs are updated, a summary is presented, and the next phase starts only after the owner approves it. The phase plan comes from the owner's brief ([docs/source/PROJECT_BRIEF.md](docs/source/PROJECT_BRIEF.md)). The early Wrapped prototype requested in the creative direction ([§12](docs/source/CREATIVE_DIRECTION.md)) is Phase 2.

| Phase | Name | Status |
|---|---|---|
| 1 | Project foundation | Complete, approved (2026-12-19) |
| 2 | Interactive Wrapped prototype (synthetic data) | Complete (2026-12-19); Phase 2.5 was authorized after it |
| 2.5 | Real-data readiness (synthetic data only) | **Complete, awaiting review** (2026-12-19) |
| 3 | Apple data extraction (investigation and validation) | Not started; needs explicit data-access authorization |
| 4 | Data normalization and analytics | Not started |
| 5 | Analytics dashboard | Not started |
| 6 | Complete Wrapped experience | Not started |
| 7 | Advanced personalization | Not started |
| 8 | macOS packaging and release | Not started |

---

## Phase 1: Project foundation (complete)

- [x] Inspect the development environment (hardware, macOS, available tools, browsers). Recorded in [docs/PERFORMANCE.md](docs/PERFORMANCE.md) and the [development log](docs/DEVELOPMENT_LOG.md).
- [x] Initialize the Git repository (`main`, no commits yet; the owner decides when to commit). Versioned hooks in `.githooks/`.
- [x] Project-local, checksum-verified toolchain in `.tools/`: uv, Python 3.14, Node 26 ([ADR 0007](docs/decisions/0007-project-local-toolchain.md)).
- [x] Backend: FastAPI app factory, loopback-only server, trusted-host checks, protected-path guard, read-only store, normalized schema.
- [x] Frontend: React, TypeScript, Vite, Tailwind CSS, Motion and Lucide, with a production Content-Security-Policy.
- [x] Design system, Echo Design: six themes with tested legibility, glass materials, type roles, motion tokens, the echo motif, ambient light, and accessibility modes; reviewable in the Design Lab.
- [x] Deterministic synthetic dataset with planted storylines for testing the Wrapped scenes.
- [x] Testing: pytest (44), Vitest (71), tooling tests (25), ruff, ESLint, `tsc`, and `make check`.
- [x] Privacy guard: `.gitignore` plus a pre-commit hook that blocks data files and any SQLite database.
- [x] Persistent documentation: CLAUDE.md, README, this roadmap, all `docs/` specifications and ADRs, and both owner documents preserved word for word.
- [x] Module folders for later phases (story engine, scenes, 3D, shaders, particles, audio, export), each with a README.

**Exit criteria (met):** `make check` passes; the API serves the synthetic dataset; the Design Lab renders all themes with no console errors or CSP violations; nothing private can be committed.

---

## Phase 2: Interactive Wrapped prototype (complete, awaiting review)

A full-screen, six-scene interactive story on **synthetic data only**, built to judge visual quality, performance, accessibility and technical complexity before the full experience is built.

**Scenes** (storyboard numbers in brackets, see [docs/WRAPPED_STORYBOARD.md](docs/WRAPPED_STORYBOARD.md)):
1. Cinematic opening: the floating echo object, the year, a glass "Begin" button [1].
2. Total messages reveal: bubbles assemble into the count [2].
3. FaceTime duration reveal: the echo becomes a clock, with a plain-language comparison [5].
4. Top contacts reveal: glass spheres sized by frequency, selectable for details [4].
5. Communication personality reveal: a deterministic archetype with the rule shown [11].
6. Animated annual summary [12].

**Must demonstrate:** at least one shared-element transition, one animated number reveal, one interactive statistic, and one three-dimensional or depth-based scene. It also needs reusable glass navigation controls, animated gradients, fluid scene transitions, animated typography and the echo motif.

**Deliverables**
- [x] Synthetic metrics endpoint (`/api/wrapped/{year}`) computed from the synthetic store by tested functions, following [docs/METRIC_DEFINITIONS.md](docs/METRIC_DEFINITIONS.md).
- [x] Story engine v0 (pure TypeScript): eligibility, deterministic ordering, skipping scenes whose data is missing ([docs/WRAPPED_ARCHITECTURE.md](docs/WRAPPED_ARCHITECTURE.md)).
- [x] Player: full screen, auto and manual playback, previous and next, arrow keys, pause and resume, replay, exit, interactive progress, and a pause while a detail overlay is open that keeps the playback position.
- [x] Six scenes, each with its own composition and motion sequence and its reduced-motion and reduced-transparency forms.
- [x] Depth scene: measured SVG, imperative three.js and React Three Fiber on the opening; chose imperative three.js with an SVG fallback, R3F not adopted ([ADR 0009](docs/decisions/0009-echo-stage-renderer.md)).
- [x] Measured frame times on this Mac in WebKit (Playwright's Safari engine; real Safari could not be automated) and Chrome, recorded in [docs/PERFORMANCE.md](docs/PERFORMANCE.md).
- [x] Prototype review notes: in the 2026-12-19 Phase 2 entry of [docs/DEVELOPMENT_LOG.md](docs/DEVELOPMENT_LOG.md).

**Exit criteria:** all six scenes play end to end with keyboard and pointer; tests cover the engine, the player state machine and the metric functions; performance and accessibility are measured, not estimated; the owner has reviewed the prototype. *All met except the owner's review.*

**Carried to Phase 6:** the click-thirds navigation zone, sound (muted by default), export rendering, and profiling the isolated long frames at scene changes. *Done in Phase 2.5:* the shortcut setting, a single contact-display function (`displayContact`), on-screen review of all eight archetype environments, and the Inner Circle label overlap.

---

## Phase 2.5: Real-data readiness (complete, awaiting review)

Prepare everything real data will need, **without accessing any**. Authorized by the owner on 2026-12-19, on branch `feat/phase-2.5-data-readiness`.

- [x] Per-launch local API authentication: token, origin and fetch-metadata checks, JSON-only writes, no CORS, document bootstrap, redacted logs ([docs/SECURITY.md](docs/SECURITY.md), [ADR 0010](docs/decisions/0010-per-launch-token-and-document-bootstrap.md)).
- [x] Data-provider architecture: a synthetic provider, Apple placeholders, the `REAL_DATA_EXTRACTION_ENABLED` gate, all source states, no synthetic fallback, generation-keyed caches, the mode always visible ([docs/DATA_ACCESS.md](docs/DATA_ACCESS.md), [ADR 0011](docs/decisions/0011-data-providers-modes-and-consent.md)).
- [x] Consent: per-source, versioned explanations; content off by default; simulated macOS permissions and onboarding; revoke all; clear generated data.
- [x] Safe SQLite infrastructure on synthetic databases: read-only locks, WAL, consistent reads, backup-API snapshots, schema profiles, structured errors ([docs/DATABASE_ACCESS.md](docs/DATABASE_ACCESS.md)).
- [x] Sensitive-information protection: redaction, allowlisted diagnostics, sanitized errors, rules for AI assistants ([docs/REAL_DATA_TESTING.md](docs/REAL_DATA_TESTING.md)).
- [x] Coverage model and notices; missing is never zero; scenes skip with reasons ([docs/DATA_COVERAGE.md](docs/DATA_COVERAGE.md)).
- [x] Contact privacy: four display modes and four per-person rules, enforced by the API; exports default to anonymous ([docs/CONTACT_PRIVACY.md](docs/CONTACT_PRIVACY.md)).
- [x] Design Lab personality gallery: all eight archetypes on dedicated synthetic personas; three new environments (Storyteller, Minimalist, Comedian).
- [x] Accessibility: a shortcut setting, shortcut scoping, focus return, the Inner Circle label layout.
- [x] Performance regression check against Phase 2 ([docs/PERFORMANCE.md](docs/PERFORMANCE.md)).
- [x] Phase 3 plan ([docs/PHASE_3_PLAN.md](docs/PHASE_3_PLAN.md)).

**Exit criteria:** `make check` passes; no Apple data accessed; the owner has reviewed the results. *All met except the owner's review.*

---

## Phase 3: Apple data extraction (needs authorization)

Investigate and validate **read-only** access to:
- `~/Library/Messages/chat.db` (with its `-wal` and `-shm` files);
- `~/Library/Application Support/CallHistoryDB/CallHistory.storedata`;
- Apple Contacts, through a permission-aware integration (the Contacts framework), not by reading its database files.

**Gate:** the owner must explicitly authorize access to actual records, naming the sources and the scope, before any of these paths is opened or listed. The authorization is recorded in the development log.

- [ ] A permissions plan: Full Disk Access (TCC) for the reading process, the Contacts permission prompt, and clear messaging when permission is missing.
- [ ] Snapshot copies made outside the repository and opened read-only; the originals are verified unchanged (size, mtime and checksum before and after).
- [ ] Schema discovery: tables, columns, timestamp epochs and units, and services (iMessage, SMS, RCS), recorded against the macOS version in use.
- [ ] Historical coverage: first and last records, gaps, the effect of Messages in iCloud, and attachments only on other devices.
- [ ] A supported-metrics matrix: what can be computed exactly, approximately, or not at all.
- [ ] A permission-gated design for message text (`text` and `attributedBody`), used only for optional analytics with consent.
- [x] A per-launch API access token before any real data is served (done in Phase 2.5, [docs/SECURITY.md](docs/SECURITY.md)).

**Exit criteria:** a validated extraction design and test fixtures that mirror the real schemas, filled with synthetic values. No private data leaves the snapshot location.

## Phase 4: Data normalization and analytics

- [ ] Importers from snapshots into the normalized store (`store/schema.sql`), idempotent and versioned.
- [ ] Handle normalization (phone numbers, emails) and contact matching.
- [ ] Metrics: messages sent and received, most contacted people, FaceTime duration and frequency, phone calls, streaks, group chats, activity patterns, per-contact analytics, comparisons between years, and optional emoji and text analytics.
- [ ] Data coverage reporting shown next to every metric that depends on coverage.
- [ ] Tests for every metric definition, against the synthetic data and real-schema fixtures.

## Phase 5: Analytics dashboard

Overview, Messages, FaceTime, Phone Calls, Contacts, Group Chats, Trends, Wrapped (entry point) and Settings. Recharts is introduced here ([ADR 0004](docs/decisions/0004-animation-library-ownership.md)). Every chart has an accessible text equivalent.

## Phase 6: Complete Wrapped experience

Expand the prototype into all 13 scenes of the storyboard, connected to validated analytics. Personalized scenes, dynamic themes, year selection, contact drill-downs, optional sound (muted by default), accessibility, and privacy-aware exports with a privacy preview (PNG at 9:16, 1:1 and 16:9; video export to be investigated).

## Phase 7: Advanced personalization

Individual contact recaps, more themes, historical comparisons, refined communication archetypes, and optional advanced on-device analytics. No cloud models and no paid APIs.

## Phase 8: macOS packaging and release

- [ ] Choose the shell: Tauri (WKWebView) versus a SwiftUI host, including whether native Liquid Glass is used for the window chrome ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#packaging-evaluation)).
- [ ] Bundle the backend as a signed sidecar, or port the data layer.
- [ ] Permissions and onboarding, performance, security review, accessibility audit, installer, code signing, notarization, distribution, and a licence decision.
