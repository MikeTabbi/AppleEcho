# Echo Design: the AppleEcho design system

Echo Design is AppleEcho's own visual language: translucent glass, environmental light, cinematic type and a recurring echo motif. It is *inspired by* the qualities of Apple's Liquid Glass (translucency, light and depth) but it is an original system. It does not reproduce Apple or Spotify branding, and **its CSS glass is not Apple's Liquid Glass** ([ADR 0006](decisions/0006-css-glass-and-its-limits.md)).

Everything here can be reviewed live in the **Design Lab** (`make dev`, then http://127.0.0.1:5173).

## Intent

- **Story first.** Echo Design serves the Wrapped story. The dashboard uses the same tokens at a quieter volume.
- **Legibility before effect.** Every text colour is tested against the brightest backdrop it can meet. Glass is used where it helps (floating controls, overlays), never as wallpaper.
- **Depth through light, not borders.** Layering, blur, rim light and shadow create depth, so there are few hard lines and no grids of identical cards.
- **One motif.** The echo (a core with off-centre rings) carries identity from the first scene to the last.

Avoid: generic admin-dashboard styling, stacks of identical cards, gradients for their own sake, glass on glass on glass, and any Apple or Spotify logo, glyph, product name used as branding, or audio.

## How tokens flow

```
src/design/themes/*.ts ─┐                                    ┌─ @property colours (cross-fade)
src/design/motion/*.ts ─┼─ EchoDesignProvider ─▶ <html style="--ae-*" data-theme data-reduce-*>
accessibility prefs ────┘   (resolve.ts)                     └─ Tailwind utilities (text-ink, bg-canvas, …)
src/styles/index.css @theme ─▶ static tokens (fonts, type scale, radii, blur tiers)
```

- **Runtime tokens** (theme colours, glass, ambient light, motion durations and curves) are TypeScript objects. The provider writes them as `--ae-*` custom properties, so switching theme is a variable swap, not a re-render of every component ([ADR 0008](decisions/0008-theme-tokens-as-css-variables.md)).
- **Static tokens** (font families, the type scale, `--radius-glass`, blur tiers) live in Tailwind's `@theme`.
- **Colour utilities** (`text-ink`, `text-ink-muted`, `bg-canvas`, `bg-accent` and so on) map to the runtime variables through `@theme inline`.
- The colour variables are registered with `@property`, so a theme change **cross-fades** rather than snapping.
- `tokens.test.ts` fails if the stylesheet reads a `--ae-*` variable that TypeScript does not produce, or if a theme's glass tier or a type role has no CSS token.

## Themes

Six themes, each defining colour, lighting, glass, ambient light, particles, display typography and a motion feel. Scenes read the active theme and never hard-code one. Themes can be chosen by the user or assigned to a scene category ([WRAPPED_ARCHITECTURE.md](WRAPPED_ARCHITECTURE.md)).

| Theme | Mood | Scheme | Canvas / text / accent | Glass | Spring | Display axes (wght, wdth) | Particles |
|---|---|---|---|---|---|---|---|
| **Echo Aurora** (default) | Blue, violet and cyan light drifting through a night sky | dark | `#070A1F` / `#F3F5FF` / `#7C8CFF` | regular | gentle | 680, 100 | balanced, drift |
| **Midnight Echo** | Black, navy and silver under a single cinematic key light | dark | `#05070D` / `#EEF2F8` / `#C7D0E0` | regular | float | 560, 88 | sparse, shimmer |
| **Emerald Flow** | Green and teal currents with liquid reflections | dark | `#04140F` / `#ECFFF7` / `#34E3A4` | regular | gentle | 640, 92 | balanced, drift |
| **Solar Echo** | Orange and amber warmth, like late sun through glass | dark | `#160903` / `#FFF5EA` / `#FF9F1C` | regular | bouncy | 720, 96 | balanced, rise |
| **Prism** | Iridescent colour splitting through optical glass | dark | `#0A0614` / `#FFFFFF` / `#FF5FD2` | thick | bouncy | 760, 100 | lush, shimmer |
| **Frost** | White and pale blue, crystalline and translucent | light | `#EEF4FB` / `#0B1A2C` / `#2F6FE4` | thick | gentle | 600, 84 | sparse, shimmer |

Each theme also defines four ambient light colours and their opacity, a secondary accent, a soft accent, a glow, and a lighting rig (key, rim and ambient colours plus an intensity) for the 3D layer. See `src/design/themes/themes.ts`.

## Legibility

The worst case for text is the brightest thing that can sit behind it. `legibility.ts` models it:

- **Over ambient light:** each ambient colour at peak opacity, composited over the canvas.
- **On glass:** that backdrop seen through the glass fill, plus the gloss at its strongest point (the top edge, sheen × `GLOSS_FACTOR` 0.22).
- Contrast is the WCAG 2 ratio, computed in sRGB with source-over compositing, as a browser does it.

`themes.test.ts` enforces the thresholds for every theme. The ratios below were computed by that model from the current theme values:

| Theme | Text / canvas | Muted / canvas | Text / surface | Muted / surface | Accent / canvas | Text over brightest light | Text on glass (worst) | Muted on glass (worst) |
|---|---|---|---|---|---|---|---|---|
| Threshold | ≥ 7 | ≥ 4.5 | ≥ 7 | ≥ 4.5 | ≥ 3 | ≥ 4.5 | ≥ 4.5 | ≥ 4.5 |
| Echo Aurora | 18.01 | 10.57 | 15.59 | 9.15 | 6.58 | 5.19 | 7.98 | 4.68 |
| Midnight Echo | 17.93 | 8.13 | 15.78 | 7.16 | 12.97 | 12.48 | 11.73 | 5.32 |
| Emerald Flow | 18.18 | 10.87 | 15.68 | 9.38 | 11.39 | 5.41 | 7.96 | 4.76 |
| Solar Echo | 18.15 | 10.83 | 16.21 | 9.68 | 9.52 | 5.17 | 8.47 | 5.06 |
| Prism | 20.02 | 12.80 | 17.86 | 11.42 | 7.45 | 4.93 | 7.82 | 5.00 |
| Frost | 15.83 | 6.30 | 17.52 | 6.97 | 4.20 | 12.98 | 15.79 | 6.28 |

**Rules that follow from the model**
- Primary text may sit directly on ambient light. **Muted text may not.** It belongs on glass or a solid surface, because over the brightest light it would fail in several themes.
- Small text, statistics and anything that must be read go on glass or a surface. Only hero and display type float on light.
- The model covers ambient light. Scenes that put bright imagery (3D objects, photos, particles) behind text must add their own check or a scrim. This is a Phase 2 requirement.
- In Phase 1 the muted colours of Echo Aurora (`#A7B0D8` → `#B4BDE3`) and Prism (`#C7BDE6` → `#D2CAEE`) were raised after the glass check failed (4.07 and 4.41 against 4.5).

## Typography

| Role | Face | Size (fluid) | Line height / tracking | Use |
|---|---|---|---|---|
| Hero | Bricolage Grotesque | `clamp(4rem, 11vw, 10.5rem)` | 0.88 / −0.045em | One per scene: the year, the big reveal |
| Display | Bricolage Grotesque | `clamp(3rem, 7vw, 6rem)` | 0.95 / −0.035em | Statistics and scene titles |
| Title | Bricolage Grotesque | `clamp(2rem, 4vw, 3.25rem)` | 1.05 / −0.02em | Section and card headings |
| Narrative | Instrument Serif, italic | `clamp(1.25rem, 2.2vw, 1.75rem)` | 1.35 | The story voice |
| Eyebrow | System UI, uppercase | `0.75rem` | 1.2 / 0.18em | Small labels |
| Interface | System UI (San Francisco on macOS) | Tailwind scale | | Everything small and functional |

- **Bricolage Grotesque** (variable: weight 200–800, width 75–100, optical size 12–96) carries numbers and titles. Its axes let type *move*: weight and width can animate in reveals. Each theme sets its own display weight and width (Frost is narrower, Prism heavier).
- **Tabular figures** (`.tabular`, `tnum`, which Bricolage supports) keep digits the same width, so count-ups don't jitter. Instrument Serif has no tabular figures, so never use it for changing numbers.
- Both faces are bundled from Fontsource under the SIL Open Font License 1.1 and never load from a CDN.
- Use only class names written out in full (`text-hero`, not `` `text-${role}` ``): Tailwind cannot see generated names.

## Materials: glass

`.glass` (via `GlassSurface`) is the material recipe:

1. **Fill:** the theme's glass colour at its `fillAlpha`, so the scene shows through tinted.
2. **Gloss:** a top-down gradient of the rim sheen, fading by 55% of the height.
3. **Backdrop:** `blur()` plus `saturate()` of what lies behind (with `-webkit-` for WebKit).
4. **Rim light:** a 1 px inner highlight on top, a faint inner shade at the bottom, and a 1 px edge in the theme's edge colour.
5. **Shadow:** a soft, deep drop shadow in the theme's shadow colour, plus an inner shadow that suggests thickness (Phase 2).
6. **Edge reflection (Phase 2):** a `::before` rim painted with an accent-tinted gradient and masked to the border (`mask-composite: exclude`, `-webkit-mask-composite: xor`), so the edge catches coloured light. It is hidden under reduced transparency and increased contrast.

| Tier | Blur | Use |
|---|---|---|
| thin | 12px | Controls and pills floating over a scene |
| regular | 22px | Panels, drill-downs and overlays |
| thick | 36px | Dense reading surfaces over busy light |

**Components** (in `src/design/materials/`)
- `GlassSurface`: any glass panel; the `tier` prop is optional (the theme's default tier otherwise).
- `GlassButton` and `GlassIconButton`: real `<button>`s. A specular highlight follows the pointer (`--px` and `--py`), and a press uses the `press` spring. The icon button requires a `label`, which becomes its accessible name and tooltip.
- `SegmentedControl`: a `<fieldset>` of native radios with a sliding glass pill (shared layout animation). It is keyboard-operable by construction.

**Honest limits:** CSS cannot bend light. There is no real refraction or lensing, no per-pixel adaptive tint, and WebKit does not support SVG displacement filters inside `backdrop-filter` (Chromium does). Echo Design suggests refraction through gloss, saturation and rim light. Real light, where a scene needs it, comes from WebGL: in Phase 2 that is the echo stage's clearcoat and iridescent rings, lit by a procedural environment map ([ADR 0009](decisions/0009-echo-stage-renderer.md)). The native option, SwiftUI's Liquid Glass for window chrome, is evaluated for packaging ([ARCHITECTURE.md](ARCHITECTURE.md#packaging-evaluation)).

**Wrapped components (Phase 2)**, built from the same tokens (classes in `src/styles/index.css`):
- player chrome: the glass control pill, progress segments and the scene-theme select;
- `chip`, a thin glass toggle for interactive statistics, with `aria-expanded`;
- the scene `Dialog`, a regular-tier glass panel with a focus trap, which pauses the story;
- `contact-orb`, a CSS glass sphere (radial highlights over accent colours);
- the editorial summary (`summary-*`) and the `export-card` preview.

Scene text sits directly over the scene, never on ambient light alone. Scene roots add a soft text-shadow halo, and muted text appears only on glass.

## The echo motif

`EchoMark` (an SVG with a viewBox of 120): a core at (44, 60) with radius 9, and three rings whose centres drift right (radius 20 at x 50, radius 33 at x 58, radius 47 at x 68). The rings open toward the right like a voice travelling outward. When animated, a "ping" ring travels outward on a slow loop. The mark is decorative (`aria-hidden`) unless it is given a label, and each instance has its own gradient id.

**How it evolves through Wrapped** (detail in [WRAPPED_STORYBOARD.md](WRAPPED_STORYBOARD.md)): a floating glass echo object (opening) → its rings shed bubbles that assemble into the message count → it splits into two flows (sent and received) → its rings become orbits for contact spheres → the rings become a clock face (FaceTime) → a ring unrolls into a timeline (longest call) → rings multiply and jostle (group chaos) → ring segments become calendar tiles (streak) → a 24-hour dial (activity) → the archetype's emblem forms inside the rings → the rings frame the summary → everything folds back into the original mark (closing).

## Ambient light

`AmbientBackground` paints the theme's four ambient colours as large, soft, slowly drifting light fields over the canvas (a 28-second ambient cycle, using GPU-friendly transforms only). It sits behind everything, at layer `ambient` (0), and holds still under reduced motion.

## Layers

Back to front, as in `src/design/tokens/layers.ts`: `ambient` (0) → `scene3d` (10, the optional WebGL canvas) → `content` (20) → `chrome` (30, playback controls) → `overlay` (40, drill-downs and dialogs).

## Accessibility modes

Each mode follows the macOS setting where the browser reports it (`prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast`). Each can be overridden to on or off in the app, and the choice persists locally.

| Mode | Effect |
|---|---|
| Reduce motion | Motion's `reducedMotion="always"`: transforms and layout animations jump to their end state, while opacity fades remain. Ambient light and echo pings stop. Wrapped scenes switch to their reduced variants. |
| Reduce transparency | Glass becomes the solid surface colour, with no backdrop blur, no gloss, no specular highlight and no edge reflection. Ambient light drops to 60% strength. The WebGL rings render more opaque. |
| Increase contrast | Everything reduced transparency does, plus muted text at full text strength, glass edges at 55% text colour and 1.5 px wide. |

## Using Echo Design in new work

1. Get colour from the utilities or `var(--ae-*)`, never from literals, and never branch on the theme id.
2. Pick the glass tier by job (control, panel, reading surface), not by look.
3. Put muted and small text on glass or a surface.
4. Use the type roles. Use `.tabular` for numbers that change.
5. Use motion tokens and springs ([MOTION_DESIGN.md](MOTION_DESIGN.md)), and provide the reduced variants.
6. Check the result in Echo Aurora, Frost and Prism, at phone width, and with increased contrast.
