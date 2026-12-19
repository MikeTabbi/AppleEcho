# Development log

Newest first. Each session records what changed, what was verified (with real results), problems hit, and what is open. Data-access authorizations are recorded here and in [PRIVACY.md](PRIVACY.md).

---

## 2026-12-19: Phase 2, interactive Wrapped prototype

**Outcome:** Phase 2 complete; awaiting the owner's review. Phase 3 has not started.
**Authorization:** the owner approved Phase 1 and authorized Phase 2 (synthetic data only) in the conversation on 2026-12-19. **No data-access authorization was given or used.**
**Data access:** none. No Apple data location was opened, listed or inspected. All work used `data/synthetic/appleecho-synthetic.db`.

### Review of the starting point
- Phase 1's `make check` passed before any change.
- Dependency versions reviewed:
  - Python 3.14.11 is a mature bugfix release;
  - Node 26.15.1 reports itself as LTS ("Lithium");
  - React 19.3.1, Vite 8.4.4, Motion 15.0.3 and TypeScript 6.0.x are unchanged.
  - No working dependency was replaced.
- The Design Lab is preserved and reachable at `#/design-lab`.

### Built
- **Metrics** (`backend/src/appleecho/metrics/`) cover messages, FaceTime, contacts, streaks, activity, double-texting, the archetype choice and the comparison.
  - `compute_wrapped(conn, year)` calculates messages (sent, received, total, by service), FaceTime (answered calls, total and longest call, video/audio split, an exact-ratio comparison) and the top 5 contacts with drill-down facts.
  - It also calculates longest streaks, activity by hour (peak and night share), double-texting share and the archetype with every candidate's status.
  - Served by `GET /api/wrapped/{year}` for 2025 and 2026. Nothing is hard-coded: every value is computed from the store.
- **Story engine:**
  - `plan()`: pure and deterministic, with eligibility, ordering, skip reasons, themes and seeds;
  - a pure player reducer with an external store, and one rAF clock on real elapsed time;
  - visibility pause, adaptive quality tiers and a dev-only frame recorder.
- **Player:**
  - full-screen route `#/wrapped/{year}`: Begin, previous/next, pause/resume, replay, exit and a full-screen toggle;
  - interactive progress segments, a year picker and a scene-theme select;
  - keyboard (arrows, Page keys, Space, Home, Escape), and touch and trackpad swipes;
  - auto and manual playback;
  - drill-downs and interactive statistics pause the story and resume from the same moment.
- **Six scenes:** see [WRAPPED_STORYBOARD.md](WRAPPED_STORYBOARD.md#phase-2-prototype).
- **Shared element:** the persistent echo stage, which changes pose in every scene.
- **Glass:** an edge-reflection rim and an inner thickness shadow, both removed under reduced transparency and increased contrast.
- **Overview page** (`#/`) with Play Wrapped and the year buttons.
- **Renderer decision** ([ADR 0009](decisions/0009-echo-stage-renderer.md)): imperative three.js 0.187.0 (MIT) with an SVG fallback. React Three Fiber 9.8.2 was installed only for the measured comparison, then removed.

### Verified (real results)
- `make check`: **exit 0**.
  - Backend: **95 passed**. Frontend: **141 passed in 15 files**. Tooling: **25 passed**.
  - ruff, ESLint and `tsc -b` clean; production build OK; privacy guard **182 files, nothing private found**.
  - The build warns that one chunk exceeds 500 kB: the lazy three.js stage chunk (557.85 kB minified, 137.44 kB gzip). That is expected and documented.
- New tests:
  - metric oracle tests over the generator's raw records for both years, and edge cases;
  - archetype and comparison rules; the API (200, 404, 422, 503); fixture parity;
  - the player reducer (every event, overlay pause, autoplay, revisit, replay, ended, frame-rate independence);
  - plan (stored plan, skips, overrides, describe sentences with real values);
  - stage poses (convergence, 60 Hz against 120 Hz, rapid retargeting, reduced motion);
  - the quality monitor, formatting, particles, the spiral and orbits;
  - player integration (Begin, keys, progress, pause, dialog pause and Escape, hidden window, replay, export preview, year, SVG fallback, reduced motion);
  - the provider's transient theme override.
- **Performance** (details and method in [PERFORMANCE.md](PERFORMANCE.md#phase-2-measurements-2026-12-19)):
  - full playback: WebKit 27.2 at 60 Hz, median / p95 frame **17 / 18 ms** in every scene; Chrome 159 at 120 Hz, **8.3 / 8.4 ms**;
  - 0 long tasks in WebKit, 1 in Chrome; the quality tier stayed at full;
  - paused: **0 animation frames** in 5 s and about 0% CPU in both engines;
  - entry bundle 142.73 kB gzip (Phase 1: 115.89).
- **Visual QA** in WebKit (headed, WebGL) and Chrome. Screenshots of all six scenes at 1440 × 900 (dark), 390 × 844 (phone), 1280 × 800 (2025):
  - themes and modes: Frost, reduced transparency with increased contrast, reduced motion, the SVG renderer;
  - builds: dev and the production build under its CSP (0 console errors).
  - A 77 s WebKit playback recording (WebM) covers Begin, the sent/received split, a contact drill-down and the export preview.
  - These files are in the session's scratch folder, not in the repository.
- **Not verified:**
  - real Safari: WebDriver needs "Allow remote automation", which is off;
  - GPU time and memory;
  - full screen on the built-in display;
  - VoiceOver;
  - the four non-FaceTimer archetype environments, on screen.

### Problems found and fixed
- **Phone layout** (390 × 844) had five overlaps:
  - the opening rings over the eyebrow;
  - FaceTime and Personality copy and the summary buttons under the controls;
  - Inner Circle labels clipped at the edges.
  - The fix: phone copy columns now start below the object, computed from stage geometry, and stop above the controls, scrolling with a fade if needed. Inner Circle gets a ranked list on phones.
- **Inner Circle spheres were offset from their orbits.** The orbit centre was applied twice; on desktop the offset was 0.03 units, so it went unseen until the phone layout.
- **The stage kept drawing while paused** (317 rAF callbacks in 5 s, in WebKit) for poses with an idle swing. Paused now means: finish the hand-off, then stop. Re-measured at 0.
- **A redundant `LOAD` on mount** remounted the opening and cross-faded it into itself. Found by the integration tests.
- **Arrow keys inside an open dialog** changed the scene behind it. Dialogs now own the keyboard (test added).
- **The Personality disclaimer** scrolled below the fold on phones. It now sits directly under the label on all sizes.
- **Earlier visual passes** fixed overlaps on desktop (opening, FaceTime legend, Inner Circle initials, call tiles, summary echo) and two console warnings (three.js iridescence range, a non-boolean attribute).

### Review notes (prototype findings)
- **Visual quality:**
  - The stage reads as one object travelling through the story.
  - Scenes 1, 3 and 4 are the strongest.
  - Scene 6 is editorial rather than a grid, as asked.
  - The synthetic data shows only The FaceTimer, so Scene 5's variety is unproven on screen.
  - While spheres pass each other, labels can overlap for a moment (seen in the recording).
- **Complexity:** the clock-driven scene model kept pause, revisit and reduced motion nearly free. Every scene is a pure function of `time`.
- **Accessibility:**
  - every statistic has a `describe` sentence (announced per scene);
  - spheres have a screen-reader list (and a visible list on phones);
  - dialogs trap and return focus;
  - reduced motion shows final values.
  - Gaps: a setting to turn off single-key shortcuts, and a VoiceOver pass.
- **Performance:** frames stay within budget at both 60 and 120 Hz on this Mac. Isolated 30 to 86 ms frames appear near scene changes and should be profiled in Safari's Timelines.

### Open items and recommendations
- **Before Phase 3 serves real statistics:** the per-launch API token ([PRIVACY.md](PRIVACY.md#controls-planned-before-real-data-is-served)).
- **Phase 6:**
  - the single-key shortcut setting, click-thirds navigation and sound (muted by default);
  - `privacyView()`, export rendering, and a Design Lab gallery of all archetype environments;
  - profiling scene-change frames in Safari, and avoiding label collisions while spheres pass;
  - per-scene code splitting if the entry grows.
- `frontend/src/three/` stays a placeholder: the stage lives in `src/wrapped/stage/`.
- Git identity is still unconfigured and was left that way.

---

## 2026-12-19: Phase 1, project foundation

**Outcome:** Phase 1 complete; awaiting the owner's approval before Phase 2.
**Data access:** none. No Apple data location (`~/Library/Messages`, `CallHistoryDB`, `AddressBook`) was opened, listed or inspected. All work used synthetic data.

### Environment inspection
- MacBook Pro (Mac17,8), M5 Pro (18-core CPU, 20-core GPU, Metal 4), 48 GB, Liquid Retina XDR 3456 × 2234 at up to 120 Hz; macOS 26.4 (25E246).
- Present: Command Line Tools (Swift 6.3.3), git 2.50.1, GNU Make 3.81, SQLite 3.51.0, system Python 3.9.6, Safari 26.4, Google Chrome.
- Absent: Homebrew, Rust, full Xcode, any global Node. Git `user.name` and `user.email` are not configured, and were left that way.
- The working folder was empty, by design: there was no earlier implementation.

### Built
- **Toolchain** ([ADR 0007](decisions/0007-project-local-toolchain.md)): `scripts/bootstrap-toolchain.sh` installs uv 0.14.0, CPython 3.14.11 and Node 26.15.1 into `.tools/`, checking each download against its published SHA-256. A `Makefile` wraps everything, and `scripts/env.sh` sets up a shell.
- **Backend:** a FastAPI app factory, loopback-only server, trusted-host middleware, the protected-path guard, a read-only store with the normalized schema (version 1), `/api/health` and `/api/dataset`.
- **Synthetic data:** a deterministic generator (seed 2026, 2025–2026, America/New_York), fictional identities, and planted storylines (214-day streak, a 4 h 47 min 12 s marathon call, a chaos group, a night-owl contact, storytellers). The writer is atomic. Measured output: 32,734 messages and 1,821 calls, fingerprint `7803b10f…`.
- **Frontend:** React 19, TypeScript 6, Vite 8, Tailwind 4, Motion 15 and Lucide, with a production CSP. **Echo Design:** six themes with legibility checks, glass materials and components, type roles with local variable fonts, motion tokens, the echo motif, ambient light, accessibility modes, and the theme provider. The **Design Lab** screen shows all of it, with live contrast ratios and a provenance badge.
- **Repository safety:** `.gitignore`, the content-aware pre-commit guard (`scripts/privacy_check.py`, which runs on Python 3.9+) and `make privacy-check`.
- **Docs:** CLAUDE.md, README, ROADMAP, the specification documents in `docs/`, eight ADRs, and both owner documents preserved word for word in `docs/source/`.
- Placeholder module folders, each with a README: story engine, scenes, 3D objects, shaders, particles, audio, export.

### Verified
- `make test`: backend **44 passed** (1.50 s), frontend **71 passed** in 8 files (0.81 s), tooling **25 passed** (0.66 s).
- `make lint`: ruff check and format, ESLint and `tsc -b` all clean. `make build` succeeded (bundle sizes in [PERFORMANCE.md](PERFORMANCE.md)).
- `make check` (lint, all tests, build, privacy scan) passed; the privacy guard scanned 120 files and found nothing private.
- End to end: `/api/health` and `/api/dataset` checked directly and through the Vite proxy. `make dev` was run in its own process group: both servers started, and one Ctrl-C (SIGINT) stopped both.
- All 103 relative links and anchors in the Markdown docs resolve.
- Security checks by hand: a forged `Host` header returned 400; `/docs` and `/redoc` returned 404; both servers listened on 127.0.0.1 only; binding to `0.0.0.0` was refused before any socket opened.
- Visual review with headless Chrome over the DevTools protocol: every section in Echo Aurora, plus Frost, Midnight Echo, Prism, phone width (390 px), reduced motion, and reduced transparency with increased contrast. The production build runs under the CSP with **no console errors or CSP violations**.

### Problems found and fixed
- The DST-unsafe timestamp arithmetic in the generator put some events on the wrong local day. It now uses wall-clock time construction.
- Streak quiet days could receive late-night spill-over sessions; they are now filtered.
- A natural call could be clipped to exactly 3:00:00, which looked like a fake value; such calls are now resampled.
- The guard's default argument blocked test monkeypatching. It is now resolved at call time, and behavioural tests use a fake protected root.
- Starlette 1.x deprecates `httpx` in its test client, so the project now uses `httpx2`.
- TypeScript 7 is incompatible with typescript-eslint (`<6.1.0`), so TypeScript is pinned to `~6.0.3`.
- WCAG checks failed for muted text on glass in Echo Aurora (4.07) and Prism (4.41). Both muted colours were raised to 4.68 and 5.00.
- Vitest stubs CSS imports, so the token-parity test saw an empty stylesheet. The real stylesheet is now served to that test only.
- In the Design Lab, the type specimen split "2026" and "conversations" mid-word, and the phone-width provenance pill wrapped. The layout was fixed and re-checked in screenshots.
- GNU Make 3.81 runs simple recipe lines without a shell and then ignores the exported `PATH`. The Makefile now calls uv and npm by absolute path.

### Changed outside the repository
- During `uv python install`, uv created a symlink `~/.local/bin/python3.14` pointing into `.tools/`. It was verified and removed, and the bootstrap now passes `--no-bin` so this cannot recur. An unrelated `copilot` binary already in that folder was left untouched.
- Temporary files (screenshots, a throwaway Chrome profile, timing scripts) live only in the session scratchpad, outside the project.

### Open for the owner
1. **Approve Phase 2** (the six-scene Wrapped prototype on synthetic data).
2. **Initial commit:** nothing is committed yet. Commit when you're ready, after setting your git identity, or ask Claude to commit once it is configured.
3. **Licence:** none chosen (all rights reserved until decided).

### Next (after approval)
Phase 2 as planned in [ROADMAP.md](../ROADMAP.md#phase-2-interactive-wrapped-prototype-next-awaiting-approval): synthetic metric functions and endpoint, the story engine, the player, six scenes, the 3D decision, and frame-time measurement.
