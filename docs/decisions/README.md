# Architecture decision records

Short records of significant decisions: the context, the choice, and its consequences. A new decision gets the next number. A changed decision gets a new ADR that supersedes the old one (the old one stays, marked "Superseded by …").

| # | Decision | Status |
|---|---|---|
| [0001](0001-local-first-loopback.md) | Local-first, with a loopback-only web architecture | Accepted |
| [0002](0002-backend-python-fastapi-sqlite.md) | Backend: Python 3.14, FastAPI and SQLite, managed by uv | Accepted |
| [0003](0003-frontend-stack.md) | Frontend: React, TypeScript 6, Vite, Tailwind CSS | Accepted |
| [0004](0004-animation-library-ownership.md) | Motion now; React Three Fiber decided in Phase 2 (see 0009); Recharts in Phase 5; GSAP not adopted; one owner per property | Accepted |
| [0005](0005-synthetic-data-strategy.md) | A deterministic synthetic dataset with planted storylines | Accepted |
| [0006](0006-css-glass-and-its-limits.md) | CSS glass that evokes Liquid Glass, with stated limits | Accepted |
| [0007](0007-project-local-toolchain.md) | A project-local, checksum-verified toolchain | Accepted |
| [0008](0008-theme-tokens-as-css-variables.md) | Theme tokens in TypeScript, delivered as CSS variables | Accepted |
| [0009](0009-echo-stage-renderer.md) | The echo stage: imperative three.js, an SVG fallback, no React Three Fiber (measured) | Accepted |
| [0010](0010-per-launch-token-and-document-bootstrap.md) | A per-launch API token, delivered in the HTML document | Accepted |
| [0011](0011-data-providers-modes-and-consent.md) | Data providers, separate modes, and application consent | Accepted |
| [0012](0012-container-units-for-scenes.md) | Wrapped scenes size themselves with container query units | Accepted |

Template: **Status · Date**, then *Context*, *Decision*, *Consequences*, *Alternatives considered*.
