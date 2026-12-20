# 0011. Data providers, separate modes, and application consent

**Status:** Accepted · **Date:** 2026-12-19

## Context
Phase 3 will add real Apple data beside the synthetic dataset. The brief required a provider architecture, a visible data mode, explicit states for every way a source can be missing, no substitution of synthetic data for missing real data, no mixing, cache invalidation on change, and per-source consent that is distinct from macOS permissions. Message content had to be off by default.

## Decision
- A `DataProvider` contract: `probe()` reads no records, `open_records()` is read-only and refuses a store labelled with the other mode, and `fingerprint()` keys caches. Implementations: `SyntheticDataProvider` (working) and three Apple placeholders that contain no paths and always report `not_implemented`.
- A single `DataService.active()` resolves mode × consent × (simulated) permission × probe into source states and at most one provider. Real mode never falls back to synthetic. `REAL_DATA_EXTRACTION_ENABLED = False` is a second gate.
- Every state change produces a new **generation**. The backend cache is emptied and the frontend discards responses from older generations.
- Consent is versioned against the explanation text. Consent given to an older version stops counting. Content needs Messages. Revoke-all returns to synthetic.
- macOS permissions are simulated, labelled as such, and never requested in this phase.
- State lives in `data/state/state.json` (0700/0600, atomic), fails closed to synthetic with nothing consented, and keeps contact rules per mode.

## Consequences
- Analytics stay mode-agnostic: metrics see the normalized schema only, and provenance travels separately.
- Real mode is visibly empty until Phase 3/4, and the UI says so instead of showing numbers.
- The Wrapped payload changed: metrics can be `null` and a `coverage` block was added, so scenes had to become null-safe ([DATA_COVERAGE.md](../DATA_COVERAGE.md)).

## Alternatives considered
- **Mode flag inside analytics:** spreads the decision across every metric. Rejected.
- **Falling back to synthetic data when real data is missing:** explicitly forbidden by the brief, and it would mislead.
- **Consent as a single switch:** too coarse. Message content in particular needs its own, default-off choice.
