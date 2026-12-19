# 0008. Theme tokens in TypeScript, delivered as CSS variables

**Status:** Accepted · **Date:** 2026-12-19

## Context
Six themes must define colour, lighting, materials, particles, typography and motion feel. Themes must be switchable at runtime, assignable per scene, and kept out of individual scene components. The same values are needed by CSS (glass, text), by JavaScript (motion, legibility tests) and later by WebGL (lighting uniforms).

## Decision
- Themes are **typed TypeScript objects** (`EchoTheme`) in `frontend/src/design/themes/`. Motion tokens are TypeScript too.
- `EchoDesignProvider` resolves the active theme plus the accessibility preferences, and writes **`--ae-*` CSS variables and `data-*` attributes on `<html>`**. Components use Tailwind utilities mapped to those variables, or `var(--ae-*)` directly.
- The colour variables are registered with `@property`, so theme changes cross-fade smoothly.
- Static tokens (fonts, the type scale, radii, blur tiers) stay in Tailwind's `@theme`.
- **Tests guard the contract:** WCAG thresholds for every theme, CSS↔TypeScript parity (every `--ae-*` variable read by the stylesheet is generated), and identical variable sets across themes.

## Consequences
- A theme switch updates variables only. No component re-renders for colour, and scenes cannot hard-code a theme.
- JavaScript consumers (WebGL lighting, export rendering) read the same TypeScript objects.
- Variable names are an API: renaming one means updating the generator, the stylesheet and the parity test together.

## Alternatives considered
- **Tailwind's `dark:` variants or class-based themes:** limited to light and dark; six themes would multiply classes.
- **A CSS-in-JS theme context:** runtime styling cost on every component, and no native cross-fades.
