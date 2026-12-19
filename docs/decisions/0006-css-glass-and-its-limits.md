# 0006. CSS glass that evokes Liquid Glass, with stated limits

**Status:** Accepted · **Date:** 2026-12-19

## Context
The creative direction asks for Liquid Glass-inspired controls and translucent, refractive materials, and forbids claiming CSS glass is identical to Apple's native Liquid Glass. The app will render in WKWebView (WebKit).

## Decision
- Echo Design's glass is a **CSS material**: a tinted fill, a gloss gradient, `backdrop-filter: blur() saturate()` (with the `-webkit-` prefix), rim lighting and a soft shadow, in three blur tiers (12, 22 and 36 px).
- Legibility is engineered, not hoped for. Text colours are tested against a worst-case model of the backdrop, and muted text never sits directly on ambient light ([DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md#legibility)).
- **No Chromium-only techniques are required.** SVG displacement filters inside `backdrop-filter` work in Chromium but not in WebKit. Refraction, where a scene truly needs it, comes from WebGL in the shared canvas.
- Docs and UI copy describe it as "glass inspired by" or "evoking" Liquid Glass, **never as Liquid Glass**.
- Native Liquid Glass (SwiftUI on macOS 26) is evaluated as a Phase 8 option for window chrome and controls.

## Consequences
- Glass looks consistent in Safari, WKWebView and Chrome. It cannot bend light or adapt its tint per pixel as the native material does.
- Reduced transparency and increased contrast turn glass solid, removing the blur cost and the legibility risk.
- `backdrop-filter` has a GPU cost that grows with area, so glass is used sparingly ([PERFORMANCE.md](../PERFORMANCE.md#known-costs-to-watch)).

## Alternatives considered
- **SVG displacement refraction:** visually closer, but Chromium-only, so it would break in the target engine.
- **WebGL glass everywhere:** realistic, but heavy for ordinary controls and harder to keep accessible.
