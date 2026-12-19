# AppleEcho Wrapped: architecture

Status: **the Phase 2 prototype is built** (six scenes, synthetic data only). The design sections below remain the contract for Phase 6. Where the prototype differs from them, "As built in Phase 2" says so. The storyboard is in [WRAPPED_STORYBOARD.md](WRAPPED_STORYBOARD.md).

## As built in Phase 2 (2026-12-19)

| Part | Where | Notes |
|---|---|---|
| Metrics | `backend/src/appleecho/metrics/` (`wrapped.py`, `comparisons.py`, `archetypes.py`) | `compute_wrapped(conn, year)` returns `WrappedInput` (Pydantic). Tested against the generator's raw records for 2025 and 2026, plus edge cases. |
| Endpoint | `GET /api/wrapped/{year}` (`api/wrapped.py`) | Read-only store, protected-path guard; 404 for a year with no events, 503 without a dataset, 422 outside 1970 to 2100. |
| Contract mirror | `frontend/src/wrapped/engine/types.ts` | Hand-written TypeScript mirror. A backend test keeps the saved fixtures (`frontend/src/wrapped/test/*.synthetic.json`) equal to `compute_wrapped`, so frontend tests use real computed values. |
| Story definitions | `frontend/src/wrapped/stories/definitions.ts` | Six definitions (orders 10 to 60). Each has `eligible`, `describe`, `theme`, a `stage` pose and `duration: { sequence, hold }`. The design's `sequence: SequenceSpec` became the scene's own timeline (below). |
| Engine | `engine/plan.ts`, `seed.ts`, `format.ts` | `plan(input, definitions, { hidden, themeOverride })`: pure, deterministic, rejects duplicate ids, records skips with reasons. |
| Player state | `engine/player.ts` (pure reducer), `engine/store.ts` | Events: `LOAD`, `BEGIN`, `NEXT`, `PREV`, `GOTO`, `PAUSE`, `RESUME`, `TOGGLE`, `TICK`, `REPLAY`. `pausedBy` holds reasons (`user`, `interaction`, `overlay`, `hidden`). The store keeps each scene's clock in a Motion `MotionValue` and re-renders React only on structural changes (scene, status, pause reasons). Exit is the route's job, not a reducer event. |
| Clock | `engine/clock.ts` | One `requestAnimationFrame` loop driven by real elapsed time, with each tick capped at 0.1 s. It requests no frames while paused, hidden, ended, or when the opening waits for Begin (measured: 0 frames in 5 s paused, in WebKit and Chrome). |
| Scenes | `scenes/` | Each scene renders from `time` (its clock): every reveal is a pure function of time (`kit/timeline.ts`), so pause freezes it, a revisit restarts it from 0, and reduced motion renders final states. Scenes own no timers. |
| Shared element | `stage/` | The persistent echo stage (three rings and a core) changes pose per scene via `stepStage`. Rendered with imperative three.js, or SVG as the fallback ([ADR 0009](decisions/0009-echo-stage-renderer.md)). |
| Player UI | `player/WrappedPlayer.tsx`, `Progress.tsx`, `useGestures.ts`, `useFullscreen.ts` | Full-screen route `#/wrapped/{year}`. Glass controls, progress segments, scene-theme select, year picker, exit. |
| Adaptive quality | `engine/quality.ts` | p95 frame time over 120 frames: tier down above 20 ms, up below 12 ms, 4 s cooldown. Tiers cap DPR (2, 1.5, 1.25, 1) and particle counts (100%, 75%, 50%, 35%). |
| Measurement hooks | `perf/frameRecorder.ts` | Only with `?perf=1`: frame intervals per scene, long tasks, startup marks, and `window.__aeWrapped` for scripted playback. Off by default. |

**Differences from the design below, to settle in Phase 6:**
- **Keyboard:** shortcuts listen on the document while the player is mounted. Inside an open dialog, only the dialog's own keys work (Escape closes it, Tab stays inside). Space is left to a focused control, and arrows are left to radio groups (the year picker). There is **no setting to turn single-key shortcuts off** yet (WCAG 2.1.4); that is a Phase 6 item.
- **Click or tap on the left or right third** for previous and next is **not implemented**. Swipes (touch and two-finger trackpad) and the buttons are.
- **Sound** is not implemented, so the player shows no sound toggle.
- **Privacy view:** names are formatted in the scenes with shared helpers. The Export preview applies the export defaults ("Contact A/B", with an opt-in to show names). A single `privacyView()` is still Phase 6 work.
- **Scenes are imported eagerly**, not code-split per scene. All six together are small next to three.js, which is lazy-loaded.
- **Hover does not pause.** Opening an interactive statistic or a drill-down pauses (`interaction` or `overlay`), and closing it resumes from the same moment.

## Pipeline

```
normalized store ─▶ metric functions (Python, tested) ─▶ GET /api/wrapped/{year} ─▶ WrappedInput
                                                                                    │
                            privacy view (on-screen | export redaction) ◀──────────┤
                                                                                    ▼
StoryDefinition[] ──────────────────────────────▶ story engine plan() ─▶ StoryPlan (ordered scenes + skips)
                                                                                    │
                                     player (state machine, clock, controls) ◀──────┘
                                                    │
                     scene components ─▶ DOM · SVG · Canvas 2D · one shared WebGL canvas
                                                    │
                                    export compositions ─▶ privacy preview ─▶ PNG saved locally
```

Responsibilities are strictly separated. **Metrics are computed once, in the backend, by tested functions.** The engine decides *which* scenes play. Scenes only *present* data, and never compute or fetch it.

## Data contract

`WrappedInput` is a single JSON document per year:
- `provenance`: source (synthetic or this Mac), dataset fingerprint, generated-at time, timezone;
- `coverage`: first and last event, days with data, known gaps, sources available, whether text analytics is enabled;
- `metrics`: keyed by metric id (`messages.total`, `facetime.longest_call` and so on, see [METRIC_DEFINITIONS.md](METRIC_DEFINITIONS.md)). A metric that cannot be computed is **absent**, never zero or estimated;
- `people`: internal contact ids with display names, for the privacy view to render or mask.

## Story definitions

Each scene is described by data, so the engine, the player and the export pipeline treat every story the same way. This covers every field required by the creative direction (§5):

```ts
interface StoryDefinition<D> {
  id: StoryId                         // unique and stable, e.g. 'year-of-conversations'
  category: StoryCategory             // opening | volume | balance | people | calls | groups | consistency | rhythm | expression | identity | summary | share
  requires: readonly MetricId[]       // required analytics data
  eligible: (input: WrappedInput) => { ok: true; data: D } | { ok: false; reason: SkipReason }
  title: (data: D) => string
  narrative: (data: D) => string      // the story voice (Instrument Serif)
  scene: LazySceneComponent<D>        // code-split scene component
  sequence: SequenceSpec              // beats, durations and curves (motion tokens only)
  theme: ThemeId | ((data: D) => ThemeId)   // default; the user's choice overrides it
  duration: { hold: number }          // seconds before autoplay advances (after the sequence completes)
  interactions: readonly InteractionSpec[]  // drill-downs, toggles, scrubbers; each declares that it pauses playback
  accessibility: {
    describe: (data: D) => string     // screen-reader sentence with real values
    reduced: ReducedVariant           // what the scene becomes under reduced motion
    fallback2d: boolean               // has a non-WebGL rendering
  }
  export: ExportSpec | null           // compositions offered and their default redactions
  order: number                       // fixed position in the story
}
```

`eligible` returns the data it checked, and the scene receives exactly that data, so a scene cannot render a statistic that was not validated.

## Story engine (`frontend/src/wrapped/engine/`)

`plan(input, definitions, options) → StoryPlan`

1. Check `requires` against the metrics present, then run `eligible` on each definition.
2. Record every skipped scene with its reason (`missing-metric`, `below-threshold`, `needs-text-consent`, `user-hidden`). Skipped scenes are listed in a debug panel and never shown as empty.
3. Order the eligible scenes by `order`, a stable and total order.
4. Resolve themes: the user's override first, then the definition's default.
5. Derive per-scene seeds (from the year and the story id) for any seeded layout, such as particle positions.

The engine is **pure and deterministic**: the same input always produces the same plan. That is what makes replay exact, and it is tested with a stored expected plan for the synthetic dataset.

## Player (`frontend/src/wrapped/`)

A pure reducer (a state machine) plus a single clock, so the playback logic is unit-testable without rendering.

```
state = { status: 'ready' | 'playing' | 'ended', index, elapsed, visit, pausedBy: Set<'user' | 'interaction' | 'overlay' | 'hidden'> }
events: BEGIN · NEXT · PREV · GOTO(i) · PAUSE(reason) · RESUME(reason) · TICK(dt) · REPLAY · EXIT
```

- **Autoplay:** `elapsed` advances only while `status = 'playing'` and `pausedBy` is empty. When the sequence and the hold have elapsed, the player sends `NEXT`. Manual navigation is always available.
- **Interaction pauses:** opening a drill-down adds `overlay`, so position and elapsed time are preserved, and closing it removes the reason and playback continues. Hovering or focusing an interactive statistic adds `interaction`.
- **Hidden window:** `visibilitychange` adds `hidden`, and nothing animates or renders while it is set.
- **Revisit resets:** every navigation increments `visit`. Scenes are keyed by `index:visit`, so revisiting a scene remounts it and its animations start from the first frame.
- **Replay** returns to the first scene with a new `visit`. **Exit** leaves full screen and releases GPU resources.

**Controls:** minimal glass controls in the `chrome` layer: previous, play and pause, next, sound (muted by default), year, and exit. The progress indicator is a row of segments. Each segment is a button ("Scene 3 of 12: Sent and Received", with `aria-current="step"` on the current one) whose fill shows elapsed time.

| Input | Action |
|---|---|
| → / Page Down | Next |
| ← / Page Up | Previous |
| Space | Pause or resume |
| Esc | Close the overlay if one is open, otherwise exit |
| Home | First scene |
| Horizontal swipe, two-finger trackpad swipe | Next or previous (thresholded and debounced) |
| Click or tap on the left or right third | Previous or next |

Shortcuts are active only while the player has focus. Single-key shortcuts can be turned off (WCAG 2.1.4). Full screen uses the Fullscreen API in a browser, and the window's full-screen mode in the packaged app.

## Scene contract (`frontend/src/wrapped/scenes/`)

A scene component receives `{ data, theme, reducedMotion, reducedTransparency, active, onInteractionStart, onInteractionEnd }` and must:
- run its `sequence` with motion tokens, start it only while `active`, and **cancel everything on exit** (animation controls stopped, timers aborted);
- render the reduced variant when `reducedMotion` is set, and solid surfaces when `reducedTransparency` is set;
- render its `describe` sentence for screen readers, with visible numbers in tabular figures;
- provide a 2D rendering when WebGL is unavailable, if it uses the 3D layer;
- never fetch, compute or format private data itself; formatting helpers come from the privacy view.

## Rendering strategy

| Need | Choice | Why |
|---|---|---|
| Text, numbers, controls | DOM, CSS, Motion | Crisp, accessible, cheap |
| Glass | CSS (`.glass`) | Evokes the material at low cost; WebKit-safe |
| Motif, morphs, dials, calendars | SVG with Motion | Resolution-independent; morphable |
| Bubble and particle fields | Canvas 2D (up to a few thousand) or instancing on the shared canvas | One draw surface instead of thousands of DOM nodes |
| Floating glass objects, refraction, camera moves | **One persistent three.js canvas**, written imperatively, with an SVG fallback ([ADR 0009](decisions/0009-echo-stage-renderer.md)) | Real light and depth where CSS cannot go; React Three Fiber was measured and not adopted |

**The shared canvas:** mounted on first use (a lazy import, so the dashboard never downloads three.js), kept for the rest of the story, and placed at layer `scene3d` (10). In Phase 2 the canvas holds only the echo stage, and scenes steer it through a `stage` pose in their definition. There is **never more than one WebGL context**.

**Budgets and adaptation**
- Render on demand: frames are drawn only when something moves, and nothing is drawn while paused or hidden.
- Device pixel ratio capped at 2. Quality tiers step down, in order: DPR (2 → 1.5 → 1.25), then particle counts, then post-processing. The tier changes when the 95th-percentile frame time over a rolling window misses the budget, with hysteresis so it does not oscillate.
- GPU cleanup: geometries, materials and textures created by a scene are disposed of on exit. Leaving Wrapped releases the WebGL context.
- If WebGL is unavailable or the context is lost, scenes switch to their 2D variants with the same data and story.

Targets and measurements: [PERFORMANCE.md](PERFORMANCE.md).

## Themes in Wrapped

A scene's theme comes from its definition (or the user's override) and is applied through the same `EchoDesignProvider` variables, so colours cross-fade between scenes. Scene components never contain theme-specific code ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)).

## Audio (`frontend/src/audio/`)

- **Muted by default.** One sound toggle in the controls, remembered locally. No sound plays before the user turns it on.
- The Web Audio API, with a small sound graph: ambient bed, transition, ripple, milestone, glass chime. Sound pauses with the player.
- Assets are **original, procedurally generated** (oscillators, noise and envelopes) **or properly licensed**. No Spotify or Apple Music audio, and no sound-alikes of their signature sounds.
- Every sound has a visual counterpart. Nothing depends on hearing.

## Exports

**Compositions, not screenshots.** Each exportable scene defines dedicated export layouts, rendered at fixed sizes and rasterized deterministically. Live DOM screenshots would capture `backdrop-filter` inconsistently and could include whatever is on screen.

| Format | Size |
|---|---|
| Vertical (9:16) | 1080 × 1920 |
| Square (1:1) | 1080 × 1080 |
| Landscape (16:9) | 1920 × 1080 |

Export types: individual scenes as PNG, an annual summary graphic, and individual contact recaps (Phase 7). Glass in exports is pre-composited (gradients and rim light), because there is no live backdrop to blur. Rendering path to evaluate in Phase 6: SVG compositions with embedded fonts rasterized through a canvas, against direct Canvas 2D drawing. Both are deterministic and testable.

**Privacy preview** (mandatory before saving): shows the exact image that will be written. Defaults:
- contact names → initials or "Contact A, B, C" (the user chooses), shown only if the user enables them for this export;
- phone numbers, email addresses and message content → **never** included;
- exact dates → optional, coarsened to month by default;
- numbers → exact, or "about" rounding if the user picks it. Statistics are never altered otherwise.

Saving is a local file write (a browser download in development, a save dialog in the packaged app). Nothing is posted, uploaded or shared automatically. **Animated video export** is a future investigation (WebCodecs encoding of the scene sequence).

## Privacy view

`privacyView(input, mode)` produces the strings scenes and exports display. On screen, names are visible by default (it is the user's own data), and a "Hide names" toggle helps when presenting to others. For export, the defaults above apply. All formatting of people and dates goes through this view, so masking cannot be bypassed by an individual scene.

## Testing

| What | How |
|---|---|
| Engine | Unit tests: eligibility, skip reasons, ordering, theme resolution, seed derivation; a stored plan for the synthetic dataset |
| Player | Reducer tests for every event, including overlay pause and resume preserving position, autoplay timing, and revisit resets |
| Scenes | Render tests: the description is present, reduced variants render their final state, exit cancels animations |
| Metrics | Backend tests against the synthetic planted storylines (exact expected values) |
| Exports | Redaction defaults applied; sizes exact; the preview equals the saved image |
| Visual and performance | Reviewed by hand in Safari and Chrome; frame times measured on this Mac |
