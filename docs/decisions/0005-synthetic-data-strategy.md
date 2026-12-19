# 0005. A deterministic synthetic dataset with planted storylines

**Status:** Accepted · **Date:** 2026-12-19

## Context
Development must not touch real communication data until the owner authorizes it (Phase 3), and the Wrapped prototype must use synthetic data only. Tests need known right answers, and screenshots and visual reviews need stable content.

## Decision
- A generator (`appleecho.synthetic`) produces a full dataset in the normalized schema: contacts, handles, direct and group conversations, messages and calls across two years.
- **Deterministic:** the same configuration (seed 2026 by default) produces identical data, proved by a SHA-256 fingerprint over the canonical records, which a test asserts.
- **Obviously fictional:** invented names, phone numbers only in the 555-0100 to 555-0199 range, emails only on `example.com`, `.org` and `.net`. A test checks every identity.
- **Realistic texture:** daily and weekly rhythms, Poisson volumes, sessions, missed calls, unknown callers, mixed services, and a 3-hour cap on natural calls (calls are resampled, not clipped). Times are built on the local wall clock, so they are safe across daylight-saving changes.
- **Planted storylines** with exact expected values: a 214-day streak, a 17,232 s marathon FaceTime call, a dominant group chat, a night-owl contact and storyteller contacts. They are recorded in `dataset_meta`, and most are asserted by tests ([METRIC_DEFINITIONS.md](../METRIC_DEFINITIONS.md#planted-storylines)).
- The output is written atomically, is git-ignored, and is regenerated with `make synth`. The UI always labels it as synthetic.

## Consequences
- Metric functions get exact expected values to test against.
- Synthetic distributions are not real distributions. Archetype thresholds must be reviewed against real data (with authorization) in Phase 4.
- Changing the generator changes the fingerprint. The generator version and the documented reference values must be updated together.

## Alternatives considered
- **Random data without a seed:** irreproducible tests and screenshots.
- **Hand-written fixtures only:** too small to exercise streaks, time-of-day patterns or performance.
