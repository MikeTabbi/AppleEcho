# 0012. Wrapped scenes size themselves with container query units

**Status:** Accepted · **Date:** 2026-12-19

## Context
Phase 2's scene CSS used viewport units (`vw`, `vh`, `vmin`). The Design Lab personality gallery plays the same scenes inside desktop and phone **frames** that are smaller than the viewport. With viewport units, text and environments were sized for the window, not the frame, and were clipped.

## Decision
- `.wrapped-player` and `.gallery-frame` are size containers (`container-type: size`).
- Scene CSS uses `cqw`, `cqh` and `cqmin` instead of `vw`, `vh` and `vmin` (22 declarations), and scene TSX uses `[Ncqh]` Tailwind values. `.scene-root` redefines the hero, display, title and narrative type sizes in `cqw`.
- In the full-screen player the container is the viewport, so the result there is unchanged (checked against screenshots in WebKit at 1440 × 900 and 390 × 844).

## Consequences
- Any future embedding (export renderer, dashboard thumbnails) gets correct sizing for free.
- Container query units are supported in Safari 16+ and every current engine, so there is no fallback cost on the reference engine.

## Alternatives considered
- **Scaling the frame with `transform: scale()`:** blurs text and breaks pointer hit areas.
- **Rendering the gallery in an iframe:** duplicates providers and contexts, and complicates the token bootstrap.
