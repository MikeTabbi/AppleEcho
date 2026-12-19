# 0009. The echo stage: imperative three.js, an SVG fallback, and no React Three Fiber

**Status:** Accepted · **Date:** 2026-12-19 · Settles the open React Three Fiber question in [0004](0004-animation-library-ownership.md)

## Context
Phase 2 Step 8 asked for a measured comparison, on the opening scene, of SVG/CSS/Motion against React Three Fiber (R3F) with three.js. The comparison had to cover visual quality, frame times, CPU and GPU, bundle size, startup, Safari compatibility, complexity, accessibility fallback and cleanup, with at most one 3D canvas.

The Wrapped story has a single persistent 3D object, the "echo stage": three rings and a core. It changes pose between scenes (echo, gather, clock, orbits, emblem, fold) and is the story's shared element. Its motion is a pure function, `stepStage` in `stage/rings.ts`: frame-rate-independent exponential easing towards a pose target. That function is shared by every renderer.

## What was compared
Three renderers drew the same opening scene, selected with `?renderer=svg|webgl|r3f`:

- **SVG** (`EchoStage2D.tsx`): projected ellipses with a glow pass.
- **Imperative three.js** (`EchoStage3D.tsx`) has one `WebGLRenderer` and an orthographic camera. The rings are tori with `MeshPhysicalMaterial` (clearcoat and iridescence), lit by a procedural `RoomEnvironment` through PMREM, plus a sprite glow and 420 dust points. It draws only while playing or settling, and disposes everything on unmount.
- **R3F 9.8.2** (an experiment file, since removed): the same geometry, materials, environment, dust and `stepStage` easing, written as JSX with `useFrame`. Colours were applied directly, without the cross-fade.

**Method:**
- `node perf.mjs` (Playwright-core 1.66.1), a 1440 × 900 viewport at device scale 2, headed.
- WebKit 27.2 (Playwright's build) and Google Chrome 159.0.8154.110, on the MacBook Pro M5 Pro in [PERFORMANCE.md](../PERFORMANCE.md).
- The opening scene idles with its slow ring motion. 10 s of `requestAnimationFrame` intervals were recorded after a 2 s settle.
- CPU is the summed `%CPU` (from `ps`) of the browser processes Playwright launched, sampled once a second, median shown. It includes the frame recorder's own loop.
- The dev server was used (unminified modules) for frames and CPU, and the production build for sizes.
- **One run per configuration.** Treat small differences as noise.

## Results (measured 2026-12-19)

| | SVG | three.js (imperative) | R3F + three.js |
|---|---|---|---|
| Lazy 3D JS, gzip (production build) | 0 | **137.4 kB** (one chunk: three.js, tree-shaken, plus our 5 kB) | **246.4 kB** (56.7 kB R3F + 187.3 kB three.js + 2.4 kB): R3F's JSX catalogue imports all of three.js, so tree-shaking is lost |
| First stage frame after navigation, WebKit | 248 ms | 580 ms | 988 ms |
| First stage frame, Chrome | 276 ms | 596 ms | 958 ms |
| WebKit frames (60 Hz), median / p95 / max | 17 / 18 / 46 ms | 17 / 18 / 37 ms | 17 / 18 / 19 ms |
| WebKit estimated dropped frames in 10 s | 3 | 1 | 0 |
| Chrome frames (120 Hz), median / p95 / max | 8.3 / 8.9 / 16.5 ms | 8.3 / 9.0 / 9.5 ms | 8.3 / 8.9 / 9.4 ms |
| Browser CPU, median: WebKit / Chrome | 33% / 62% | 27% / 55% | 26% / 59% |
| Long tasks (> 50 ms) during the window | 0 | 0 | 0 |

WebKit's `requestAnimationFrame` timestamps are whole milliseconds, so its 60 Hz frames read as 16 to 17 ms. GPU time was not measured separately: Instruments needs full Xcode (Phase 8). The figures are a single run on one fast machine.

## Decision
1. **The stage renders with imperative three.js** when WebGL is available. It is lazy-loaded on first use of Wrapped (never for the Design Lab or the overview), uses one canvas, and draws only while playing or settling.
2. **SVG is the fallback**: no WebGL, a lost context (switched automatically), or a forced `?renderer=svg`. It uses the same `stepStage` poses, so scenes look composed either way.
3. **React Three Fiber is not adopted.** The dependency was installed only for the experiment and has been removed.

## Why
- **Same smoothness, real costs.** In both engines R3F and imperative three.js had the same median and p95 frame times and similar CPU. R3F added 109 kB gzip to the lazy 3D download (246.4 against 137.4 kB) and delayed the first stage frame by about 360 to 410 ms in both engines.
- **The stage is one persistent object updated every frame.** In R3F that still means refs mutated in `useFrame`, so JSX adds a reconciler without simplifying the code. Scene content (bubbles, spheres, text) is DOM with Motion, where accessibility and layout are easier.
- **Lint friction.** R3F's usual pattern assigns to the `scene` and `camera` its hooks return (the environment map, an orthographic fit). The project's `react-hooks/immutability` rule rejects that, so the experiment file did not pass `make lint`.
- **Upgrade coupling.** R3F 9.8.2 declares `react >=19 <19.4`. Adopting it would tie React upgrades to R3F releases.
- **SVG versus WebGL:** SVG starts fastest but used more CPU in both engines in this run, and cannot give the rings their glassy, iridescent depth. It is the right fallback, not the primary look.

## Consequences
- three.js (MIT, 0.187.0) is a runtime dependency; `@types/three` 0.187.0 is a dev dependency. The stage chunk is 137.4 kB gzip, loaded only when Wrapped opens with WebGL available.
- The stage owns its cleanup: geometries, materials, textures, the PMREM target and the renderer are disposed on unmount, then `forceContextLoss()` is called. A `webglcontextlost` event switches to SVG.
- Revisit if a later phase needs many independent 3D objects composed in React (for example an interactive 3D dashboard). That would need a new ADR.

## Alternatives considered
- **R3F with drei:** more helpers, more bundle. Rejected for the reasons above.
- **SVG only:** the lightest option, but it falls short of the creative direction's "cinematic, dimensional" opening. It stays as the fallback.
- **CSS 3D transforms:** no lighting or materials. Not pursued.
