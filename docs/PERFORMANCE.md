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
