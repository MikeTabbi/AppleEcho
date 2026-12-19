# 0001. Local-first, with a loopback-only web architecture

**Status:** Accepted · **Date:** 2026-12-19

## Context
AppleEcho analyses private communication records. The owner requires a local-first architecture, no mandatory cloud, no paid APIs, and no external transmission of private data. The UI must be rich (motion, 3D, glass), which the web platform does best. The data work (SQLite, analytics) suits Python.

## Decision
- Run everything on the user's Mac: a Python backend and a web UI, connected over HTTP **on loopback only** (127.0.0.1).
- The server refuses any non-loopback bind and accepts only `Host: 127.0.0.1` or `localhost` (DNS-rebinding defence).
- No remote assets: fonts are bundled, Swagger and ReDoc (which load from a CDN) are off, and the production CSP allows only `'self'`.
- In packaging (Phase 8), the same split runs inside a native shell. The loopback HTTP link may be replaced by native IPC.

## Consequences
- No accounts, sync or servers to secure or pay for.
- Other local processes can reach a loopback port, so a per-launch token is required before real data is served (Phase 3).
- Two processes in development (`make dev` starts both).

## Alternatives considered
- **A cloud backend:** rejected outright by the requirements.
- **A pure browser app reading files directly:** browsers cannot read `~/Library/Messages`, and permissions (Full Disk Access) attach to native processes.
- **All-native Swift:** strong for packaging and real Liquid Glass, but slower to iterate on cinematic web-style motion. Kept open for Phase 8 ([ARCHITECTURE.md](../ARCHITECTURE.md#packaging-evaluation)).
