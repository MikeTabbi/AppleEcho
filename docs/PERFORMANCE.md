# Performance

AppleEcho Wrapped must feel smooth on Apple silicon: fluid motion, instant controls, and a Mac that stays cool when nothing is playing. This page lists the targets, the development hardware, and **only numbers that were measured**. Anything not yet measured says so.

## Development hardware (measured reference)

| | |
|---|---|
| Machine | MacBook Pro (Mac17,8), Apple M5 Pro |
| CPU / GPU | 18-core CPU (6 Super + 12 Performance) / 20-core GPU, Metal 4 |
| Memory | 48 GB |
| Display | Built-in Liquid Retina XDR, 3456 × 2234, ProMotion (up to 120 Hz) |
| OS | macOS 26.4 (25E246) |
| Browsers | Safari 26.4 (the reference engine, because Tauri uses WKWebView); Google Chrome (headless screenshots and profiling) |

## Targets

| Area | Target | Source |
|---|---|---|
| Wrapped playback | **≥ 60 fps sustained** during normal playback; aim for 120 fps on ProMotion where feasible. Frame budget 16.7 ms (8.3 ms at 120 Hz); 95th-percentile frame time within budget per scene | Creative direction §11 |
| Transitions | No main-thread task over 50 ms during a scene transition | |
| Controls | Visual response to input within 100 ms | |
| Scene start | First frame of the next scene within 100 ms of navigation (scenes preloaded one ahead) | |
| Idle | **No animation frames** while paused, hidden or minimized; near-zero CPU when idle | Creative direction §11 |
| GPU | One WebGL context at most; GPU resources released on scene exit and when leaving Wrapped | |
| Initial JavaScript | ≤ 150 kB gzip for the app shell; three.js only in a lazy chunk, never in the initial bundle | |

## Measured baseline (Phase 1, 2026-12-19)

Phase 1 had no Wrapped scenes, so no frame-rate figures. Phase 2's measurements are in the next section.

**Production bundle** (`make build`, Vite 8.4.4, sizes as reported by Vite; kB = 1000 bytes):

| Asset | Size | gzip | Loaded |
|---|---|---|---|
| Entry JS (React, ReactDOM, Motion, the Lucide icons used, app code) | 350.86 kB | 115.89 kB | At start |
| CSS | 31.49 kB | 7.33 kB | At start |
| Bundler runtime | 0.59 kB | 0.35 kB | At start |
| Motion on-demand chunks (layout, drag, measure) | 36.88 + 14.86 + 2.88 kB | 11.6 + 5.2 + 1.3 kB (gzip −9) | When Motion needs them |
| Bricolage Grotesque, Latin subset (woff2) | 131.5 kB | — | When displayed |
| Instrument Serif, Latin, regular and italic (woff2) | 21.0 + 22.1 kB | — | When displayed |

Other font subsets (Latin Extended, Vietnamese) are emitted but downloaded only if the page uses those characters (`unicode-range`). The entry bundle is mostly Motion's modules (219 of 278 source files), then React and the app. It is within the 150 kB gzip shell budget.

**Tooling and data**

| Measurement | Result |
|---|---|
| `vite build` | 171 ms |
| Vite dev server ready | 100 ms |
| Synthetic generation, `generate()` (5 runs) | median 92 ms (85–95 ms) |
| Synthetic write to SQLite (5 runs) | median 150 ms (148–159 ms) |
| Synthetic dataset size | 3,649,536 bytes (32,734 messages, 1,821 calls) |
| Backend tests (44) | 1.50 s |
| Frontend tests (71, 8 files) | 0.81 s |
| Tooling tests (25) | 0.66 s |

## Phase 2 measurements (2026-12-19)

**Setup:**
- Engines: WebKit 27.2 (Playwright's build of the Safari engine; Safari itself could not be automated because "Allow remote automation" is off) and Google Chrome 159.0.8154.110.
- Tooling: Playwright-core 1.66.1, headed windows, a 1440 × 900 viewport at device scale 2, the Mac above, on battery or mains as found.
- Data: the synthetic 2026 year from the dev server (`make dev`). Bundle sizes come from the production build.
- Frame times come from the `?perf=1` recorder (`requestAnimationFrame` intervals per scene). CPU is the summed `%CPU` (from `ps`) of the browser processes Playwright launched, sampled once a second, and includes the recorder's own loop.
- **Single runs.** WebKit reports rAF times in whole milliseconds, so its 60 Hz frames read as 16 to 17 ms. Chrome ran at 120 Hz.
- "Dropped" is an estimate: the sum over frames of round(interval ÷ median) − 1.

**Full playback** (Begin, then autoplay through scenes 2 to 6, about 70 s, WebGL stage):

| Scene | WebKit (60 Hz) median / p95 / max | WebKit dropped (est.) | Chrome (120 Hz) median / p95 / max | Chrome dropped (est.) |
|---|---|---|---|---|
| 2 A Year of Conversations | 17 / 18 / 31 ms | 1 | 8.3 / 8.5 / 16.7 ms | 1 |
| 3 FaceTime Era | 17 / 18 / 60 ms | 3 | 8.3 / 8.4 / 33.3 ms | 3 |
| 4 Inner Circle | 17 / 18 / 86 ms | 7 | 8.3 / 8.4 / 41.7 ms | 4 |
| 5 Personality | 17 / 18 / 43 ms | 2 | 8.3 / 8.4 / 50 ms | 7 |
| 6 Year in Numbers | 17 / 18 / 52 ms | 4 | 8.3 / 8.5 / 33.3 ms | 3 |
| **All** | **17 / 18 / 86 ms** (4,389 frames) | 17 | **8.3 / 8.4 / 50 ms** (8,745 frames) | 18 |

- Long tasks (> 50 ms): 0 in WebKit, 1 in Chrome. The quality tier stayed at 0 (full quality) in both.
- Browser CPU during playback, median (max): WebKit 42.6% (104.8%), Chrome 73.7% (172.6%). These are summed across processes, so they can exceed 100%.
- Against the target: the 95th-percentile frame time is within budget in every scene, at both 60 and 120 Hz. The isolated long frames (31 to 86 ms) cluster at scene changes. They are worth profiling in Safari's Timelines in Phase 6.

**Opening scene, by renderer** (10 s idle animation after a 2 s settle; details and the decision in [ADR 0009](decisions/0009-echo-stage-renderer.md)):

| | SVG | three.js (shipped) | R3F (experiment, removed) |
|---|---|---|---|
| WebKit median / p95 / max | 17 / 18 / 46 ms | 17 / 18 / 37 ms | 17 / 18 / 19 ms |
| Chrome median / p95 / max | 8.3 / 8.9 / 16.5 ms | 8.3 / 9.0 / 9.5 ms | 8.3 / 8.9 / 9.4 ms |
| First stage frame (WebKit / Chrome) | 248 / 276 ms | 580 / 596 ms | 988 / 958 ms |
| Browser CPU median (WebKit / Chrome) | 33% / 62% | 27% / 55% | 26% / 59% |

**Startup** (navigation to `#/wrapped/2026`, dev server; marks from `performance.now()`):
- player mounted: 201 to 237 ms (WebKit), 201 to 229 ms (Chrome);
- first WebGL stage frame: 570 to 600 ms;
- first SVG frame: 248 to 276 ms.

**Idle** (Begin, play 3 s, Pause, wait 4 s for the stage to finish its hand-off, then count for 5 s, without the recorder):

| | rAF callbacks while paused (5 s) | Browser CPU while paused | rAF callbacks playing (2 s) |
|---|---|---|---|
| WebKit | **0** | 0.1% | 480 |
| Chrome | **0** | 0.0% | 964 |

The first WebKit idle run found **317 callbacks in 5 s while paused**. Poses with an idle swing never counted as "settled", so the stage kept drawing. It was fixed (stop after the pose hand-off when paused) and re-measured as above. A hidden window adds the `hidden` pause reason, so the same path applies. Hidden-window behaviour is covered by a test but was not separately measured in a browser.

**Production bundle** (`vite build`, Vite 8.4.4, kB = 1000 bytes):

| Asset | Phase 1 | Phase 2 | Loaded |
|---|---|---|---|
| Entry JS | 350.86 kB · 115.89 kB gzip | 435.93 kB · **142.73 kB gzip** (+26.8) | At start |
| CSS | 31.49 kB · 7.33 kB gzip | 51.85 kB · 10.76 kB gzip | At start |
| Echo stage (three.js, tree-shaken) | — | 557.85 kB · **137.44 kB gzip** | Lazily, when Wrapped opens with WebGL |
| Motion on-demand chunks | 11.6 + 5.2 + 1.3 kB gzip | unchanged | When Motion needs them |

The entry stays inside the 150 kB gzip shell budget, and three.js is never in the initial bundle. `vite build` took 200 ms. The Design Lab and the overview never download the stage chunk.

**Not measured in Phase 2:**
- GPU time and power (Instruments needs full Xcode, Phase 8);
- memory;
- real Safari (WebKit only);
- the built-in display at full screen (3456 × 2234);
- slower Macs;
- frame times under reduced transparency or the lower quality tiers (the tiers never engaged on this machine).

## Phase 2.5 regression check (2026-12-19)

**Question:** did authentication, the provider layer, coverage, contact privacy, container units and the new environments slow Wrapped down compared with Phase 2?

**Setup:** same machine, engines (WebKit 27.2, Google Chrome 159.0.8154.110), Playwright-core 1.66.1, headed, 1440 × 900 at device scale 2, `make dev` with the synthetic 2026 year (the dev API now requires the token, so pages were loaded through the Vite bootstrap). The script, which is not committed, ran from a scratch folder: `perf.mjs` for startup, playback and idle, and `tier.mjs` for the repeat runs. Mains or battery as found. **Run counts are stated per row.** WebKit reports rAF times in whole milliseconds.

**Startup** (3 fresh contexts per engine; marks from `performance.now()`):

| | Phase 2 | Phase 2.5 |
|---|---|---|
| Player mounted, WebKit | 201–237 ms | 144–181 ms (181, 149, 144) |
| Player mounted, Chrome | 201–229 ms | 147–187 ms (187, 147, 150) |
| First WebGL stage frame, WebKit | 570–600 ms | 489–543 ms (543, 495, 489) |
| First WebGL stage frame, Chrome | 596 ms | 530–573 ms (573, 530, 535) |

No regression. The first run in each engine is the slowest (cold module cache).

**Full playback** (Begin, then autoplay to the end of scene 6. **2 runs per engine**, both shown as run 1 · run 2; median / p95 / max):

| Scene | WebKit (60 Hz) | Chrome (120 Hz) |
|---|---|---|
| 2 A Year of Conversations | 17/19/33 · 17/19/25 ms | 8.3/8.4/24.4 · 8.3/8.4/25.0 ms |
| 3 FaceTime Era | 17/19/59 · 17/19/63 ms | 8.3/8.5/33.3 · 8.3/8.5/33.2 ms |
| 4 Inner Circle | 17/18/85 · 17/18/87 ms | 8.3/8.5/41.6 · 8.3/8.4/40.0 ms |
| 5 Personality | 17/18/46 · 17/18/42 ms | 8.3/8.7/25.0 · 8.3/8.6/25.4 ms |
| 6 Year in Numbers | 17/19/42 · 17/19/42 ms | 8.3/8.5/33.3 · 8.3/8.7/33.3 ms |
| **All** | **17/19/85 · 17/19/87 ms** (3,542 · 3,545 frames) | **8.3/8.5/41.6 · 8.3/8.5/40.0 ms** (7,068 · 7,067 frames) |
| Dropped (est.) | 17 · 15 | 15 · 15 |
| Long tasks > 50 ms | 0 · 0 (WebKit does not report them) | 0 · 0 |
| Browser CPU median (max) | 50.3% (102%) · 48.6% (104%) | 82.2% (196%) · 83.4% (183%) |

- Playback lasted about 59 s per run. Phase 2's runs (about 70 s) included time after the last scene, so frame totals are not directly comparable. Per-frame statistics are.
- **WebKit p95 is 19 ms in three scenes, where Phase 2 measured 18 ms.** Because WebKit rounds to whole milliseconds, a 1 ms step is within rounding noise, but it is reported rather than hidden. The Inner Circle scene, which now runs per-frame label layout, kept its Phase 2 values (p95 18 ms, max 85–87 ms against 86 ms).
- **Quality tier:** in one of the two WebKit playback runs, the adaptive monitor stepped down to tier 1 (device-pixel ratio 1.5) once. Three further WebKit runs (`tier.mjs`) stayed at tier 0 throughout. Result: 1 step-down in 5 WebKit runs; Chrome stayed at tier 0. Phase 2 never saw a step-down in its single run.
- **Found while measuring, from Phase 2:** at 60 Hz the tier can never step back up. Recovery needs a p95 below 12 ms (`UP_MS` in `wrapped/engine/quality.ts`), but a 60 Hz frame is 16.7 ms. So one bad window lowers the pixel ratio for the rest of the story. Phase 2.5 does not change this behaviour. It is logged for Phase 6 (make the thresholds relative to the display's refresh interval).
- The isolated long frames (25–87 ms) still cluster at scene changes, as in Phase 2.

**Idle** (Begin, play 3 s, Pause, wait 4 s, then count rAF callbacks for 5 s, recorder off; 1 run per engine):

| | rAF while paused (5 s) | CPU while paused | rAF playing (2 s) |
|---|---|---|---|
| WebKit | **0** | 0.1% | 484 |
| Chrome | **0** | 3.1% | 960 |

Chrome's paused CPU (3.1%, against 0.0% in Phase 2) is the median of five 1 s `ps` samples summed across Chrome's processes. The frame count shows no rendering, so it is likely background browser work. It was not investigated further.

**Memory** (first measurement in the project): Chrome `performance.memory.usedJSHeapSize` after a full playback was **49.4 MB** (1 run). WebKit does not expose it.

**API** (warm cache, `curl` with the token, 6 requests each): `/api/health` 0.7–1.2 ms, `/api/data/status` 1.0–1.2 ms, `/api/wrapped/2026` 1.0–1.2 ms (cached by generation), `/api/dataset` 5.4–5.8 ms.

**Production bundle** (`vite build`, Vite 8.4.4):

| Asset | Phase 2 | Phase 2.5 | Loaded |
|---|---|---|---|
| Entry JS | 435.93 kB · 142.73 kB gzip | 440.64 kB · **145.30 kB gzip** (+2.6) | At start |
| CSS | 51.85 kB · 10.76 kB gzip | 57.21 kB · 11.54 kB gzip | At start |
| Echo stage (three.js) | 557.85 kB · 137.44 kB gzip | 557.85 kB · 137.46 kB gzip | Lazily, in Wrapped with WebGL |
| Design Lab (with the gallery) | in entry | 82.36 kB · 14.80 kB gzip | Lazily, `#/design-lab` |
| Settings | — | 15.10 kB · 5.34 kB gzip | Lazily, `#/settings` |
| Onboarding | — | 7.69 kB · 2.92 kB gzip | Lazily, `#/onboarding` |
| Shared settings pieces | — | 0.94 + 0.39 kB gzip | With Settings or Onboarding |

The entry stays inside the 150 kB gzip budget, with 4.70 kB of headroom left. Settings, Onboarding and the Design Lab were made lazy so that the Phase 2.5 screens do not grow the entry. `vite build` took 183 ms. Sizes are from the final `make check` build. The frame, startup and idle runs used the dev server just before the last small changes (stale-consent handling, dialog opacity, the pre-paint background rule), none of which touch the playback path.

**Not measured in Phase 2.5:**
- real Safari (remote automation is off);
- GPU time and power;
- WebKit memory;
- reduced-transparency frame times;
- a cold API cache;
- the built-in display at full screen.

## How measurements are taken

- **Frame times:** a development-only recorder (`?perf=1`, `frontend/src/wrapped/perf/frameRecorder.ts`) logs `requestAnimationFrame` intervals per scene during scripted playback. The Phase 2 scripts (Playwright, run from a scratch folder, not committed) read `window.__aePerf`.
- **Profilers:** Safari Web Inspector (Timelines → Rendering Frames, the reference) and Chrome's Performance panel.
- **Idle check:** an init script counts `requestAnimationFrame` calls while paused, with the recorder off.
- **Packaged app (Phase 8):** Instruments (Metal System Trace, Time Profiler), which needs full Xcode.
- Results go into this file with the date, browser version and build.

## Techniques and status

| Technique | Status |
|---|---|
| Reduced-motion alternatives | ✅ provider and CSS; every scene renders final states with fades only |
| Reduced-transparency alternatives | ✅ solid glass, ambient light dimmed |
| High-contrast text | ✅ increased-contrast mode; WCAG checks in tests |
| Keyboard accessibility | ✅ native controls; player shortcuts; dialogs trap focus and return it |
| Screen-reader statistic descriptions | ✅ `describe` per scene, announced on each scene change; sr-only lists for spheres |
| Lazy loading of 3D scenes | ✅ the stage chunk loads only when Wrapped opens with WebGL |
| GPU resource cleanup | ✅ geometries, materials, textures and the renderer are disposed on unmount, then `forceContextLoss()`; context loss switches to SVG |
| Animation cancellation | ✅ scenes are pure functions of a clock that freezes on exit (`useIsPresent`) and on pause; no scene timers |
| Adaptive rendering quality | ✅ four tiers from rolling p95 frame time, with hysteresis (never triggered on this Mac) |
| Efficient particle counts | ✅ Canvas 2D particle field scaled by tier; redrawn only when time or the split changes |
| Device pixel ratio limits | ✅ capped at 2, then 1.5, 1.25, 1 by tier |
| WebGL fallback scenes | ✅ SVG stage with the same poses; forced with `?renderer=svg` |
| Idle behaviour | ✅ no frames while paused (measured), hidden pauses the story, ambient CSS loops pause with the player |

## Known costs to watch

- **`backdrop-filter`** blurs everything behind a glass surface each time it changes. At 3456 × 2234 that is a lot of pixels. Wrapped scenes should keep few large glass surfaces on screen at once, never animate blur radii, and prefer the thin tier for floating controls. Phase 2 will set a measured budget.
- **Ambient light** uses large blurred layers moved by transforms only. Its cost will be measured at full screen in Phase 2.
- **Variable fonts:** animating weight or width re-lays out text. Keep it to hero moments, not continuous loops.
- **Motion's layout animations** measure the DOM. Avoid them on large subtrees during scene playback.
