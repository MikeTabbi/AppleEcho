# AppleEcho

AppleEcho turns a year of iMessage, FaceTime and phone calls into a story worth replaying. **AppleEcho Wrapped** is a full-screen, interactive, cinematic annual recap. **AppleEcho Analytics** is a calm, permanent dashboard behind it.

It runs entirely on your Mac. Nothing is uploaded, there are no accounts, and the app never needs a network connection to work.

> **Not affiliated with Apple.** AppleEcho is an independent project. It is not affiliated with, endorsed by, or sponsored by Apple Inc. Apple, iMessage, FaceTime and macOS are trademarks of Apple Inc. "Wrapped" describes the format and has no connection to Spotify.

## Status

**Phase 2.5, real-data readiness, is complete and awaiting the owner's review.** What exists today:

- a local API (FastAPI, loopback only, per-launch token) serving a deterministic **synthetic** dataset of fictional people, numbers and conversations;
- **Echo Design**, the design system: six themes, glass materials, cinematic type, motion tokens, the echo motif, and accessibility modes, all reviewable in the Design Lab;
- the **Wrapped prototype**: six interactive scenes on synthetic data, and a personality gallery for all eight archetypes;
- **real-data readiness**: data providers with a closed Phase 3 gate, per-source consent (message content off by default), simulated macOS permissions, a data-coverage model, contact privacy controls, and safe SQLite access, all exercised on synthetic data only;
- tests, linting, a privacy guard for commits, and the project documentation.

No real communication data has been read. Reading Apple's databases is Phase 3, and it starts only with the owner's explicit authorization. See [ROADMAP.md](ROADMAP.md).

## Quick start

Requirements: macOS on Apple silicon or Intel, `curl`, `git` and `make` (all part of macOS and its Command Line Tools). You don't need Homebrew, a global Python or a global Node: `make setup` downloads pinned, checksum-verified copies of uv, Python 3.14 and Node into `.tools/` inside the project.

```sh
make setup   # toolchain, dependencies, git hooks, synthetic dataset
make dev     # API on 127.0.0.1:8787 and UI on 127.0.0.1:5173 (Ctrl-C stops both)
```

Then open http://127.0.0.1:5173 for the overview. From there: Wrapped (`#/wrapped/2026`), Data & privacy (`#/settings`), the simulated onboarding (`#/onboarding`) and the Design Lab (`#/design-lab`). The page receives its per-launch API token from the dev server. After restarting `make dev`, reload open pages.

| Command | |
|---|---|
| `make test` | Backend (pytest), frontend (Vitest) and tooling tests |
| `make lint` | ruff, ESLint and the TypeScript type check |
| `make check` | lint, test, build and privacy-check together |
| `make synth` | Regenerate the synthetic dataset |
| `make help` | Every command |

To run `npm`, `node` or `uv` by hand, first run `source scripts/env.sh` in your shell.

## Privacy in one paragraph

AppleEcho will read Apple's local databases only with your permission, only from private read-only copies, and never write to the originals. The local API listens only on 127.0.0.1, rejects requests addressed to any other host name or sent from other websites, and requires a token created fresh at each launch. You choose each source separately, and message text stays off unless you turn it on. The UI loads nothing from the internet. Shared images hide names, numbers, email addresses and message text by default, and nothing is ever posted automatically. A pre-commit hook refuses to commit anything that looks like communication data, including any SQLite file. Details: [docs/PRIVACY.md](docs/PRIVACY.md).

## Documentation

| | |
|---|---|
| [ROADMAP.md](ROADMAP.md) | The eight phases, their exit criteria and approval gates |
| [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) | Vision, the two experiences, principles |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design, security model, Apple data plan, packaging |
| [docs/PRIVACY.md](docs/PRIVACY.md) | Data handling, controls, rules for development |
| [docs/SECURITY.md](docs/SECURITY.md) | Local API authentication, token bootstrap, threat model |
| [docs/DATA_ACCESS.md](docs/DATA_ACCESS.md) | Providers, data modes, source states, consent, simulated permissions |
| [docs/DATABASE_ACCESS.md](docs/DATABASE_ACCESS.md) | Safe read-only SQLite access and snapshots |
| [docs/DATA_COVERAGE.md](docs/DATA_COVERAGE.md) | Coverage, completeness and notices |
| [docs/CONTACT_PRIVACY.md](docs/CONTACT_PRIVACY.md) | Display modes and per-person privacy rules |
| [docs/DATA_SCHEMA.md](docs/DATA_SCHEMA.md) | The normalized store, API payloads and saved state |
| [docs/REAL_DATA_TESTING.md](docs/REAL_DATA_TESTING.md) | Rules for testing with real data safely (from Phase 3) |
| [docs/PHASE_3_PLAN.md](docs/PHASE_3_PLAN.md) | The plan for Apple data extraction (not started) |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Echo Design: themes, glass, type, motif, legibility |
| [docs/MOTION_DESIGN.md](docs/MOTION_DESIGN.md) | Motion tokens, patterns, library ownership |
| [docs/WRAPPED_STORYBOARD.md](docs/WRAPPED_STORYBOARD.md) | The 13 scenes and the Phase 2 prototype |
| [docs/WRAPPED_ARCHITECTURE.md](docs/WRAPPED_ARCHITECTURE.md) | Story engine, player, rendering, export |
| [docs/METRIC_DEFINITIONS.md](docs/METRIC_DEFINITIONS.md) | Exact metric definitions and the synthetic dataset |
| [docs/PERFORMANCE.md](docs/PERFORMANCE.md) | Targets, hardware and measured baselines |
| [docs/DEVELOPMENT_LOG.md](docs/DEVELOPMENT_LOG.md) | What changed, session by session |
| [docs/decisions/](docs/decisions/README.md) | Architecture decision records |
| [docs/source/](docs/source/) | The owner's original brief and creative direction, verbatim |

## Licence

No licence has been chosen yet. Until the owner picks one, all rights are reserved. Third-party dependencies keep their own licences (MIT, BSD-3-Clause, ISC, Apache-2.0 and, for the fonts, OFL-1.1). See [ADR 0004](docs/decisions/0004-animation-library-ownership.md) and [ADR 0003](docs/decisions/0003-frontend-stack.md).
