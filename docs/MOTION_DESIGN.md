# Motion design

Motion in AppleEcho explains. Things **assemble** to show a total, **split** to compare, **orbit** to show closeness, **unroll** to show time, and **fold back** to close the story. If an animation does not say something, it is decoration, and it should be removed or made quieter.

The tokens live in `frontend/src/design/motion/` and are mirrored to CSS as `--ae-duration-*` and `--ae-ease-*`. The Design Lab's Motion section plays them side by side.

## Principles

1. **Meaning first.** Every scene's motion sequence must express the scene's idea (see [WRAPPED_STORYBOARD.md](WRAPPED_STORYBOARD.md)). No two scenes share the same layout with only the number changed.
2. **Time-based, never frame-based.** Durations are in seconds, and 3D updates use the frame delta. This Mac's display runs at up to 120 Hz, so per-frame increments would run twice as fast as on a 60 Hz screen.
3. **Springs answer, curves narrate.** Anything that responds to the user uses a spring, so it can be interrupted and keeps velocity. Anything that tells the story on a schedule uses a duration and a curve, so it can be choreographed and replayed exactly.
4. **One owner per property.** Two libraries never animate the same property of the same element (see the [ownership table](#ownership)).
5. **Interruptible and resettable.** Any animation can be cancelled at any moment, and revisiting a scene restarts it from its first frame.
6. **A calm twin for everything.** Every pattern has a reduced-motion form that keeps the information and drops the movement.
7. **Cheap properties.** Animate `transform` and `opacity`. Do not animate layout properties, backdrop blur radii or large shadows.

## Tokens

### Durations (`duration`)

| Token | Seconds | Use |
|---|---|---|
| `instant` | 0.10 | State echoes: a pressed state, a checkmark |
| `quick` | 0.20 | Hover, small toggles, exits of small elements |
| `base` | 0.35 | Default UI transitions, scene exits |
| `gentle` | 0.60 | Panels, overlays, theme cross-fades, arrivals |
| `slow` | 0.90 | Staggered narrative lines, larger moves |
| `cinematic` | 1.40 | Hero reveals, number count-ups |
| `epic` | 2.40 | Opening and closing moments only |
| `ambient` | 28 | One cycle of the ambient light drift (looping) |

Exits are always shorter than entrances: leaving should never hold the story up.

### Curves (`ease`, cubic Bézier)

| Token | Values | Use |
|---|---|---|
| `standard` | 0.2, 0, 0, 1 | Default for UI transitions |
| `enter` | 0.16, 1, 0.3, 1 | Arrivals: fast start, long soft landing |
| `exit` | 0.7, 0, 0.84, 0 | Departures: accelerate away |
| `ripple` | 0.22, 1, 0.36, 1 | The echo ping and expanding rings |
| `inOut` | 0.65, 0, 0.35, 1 | Symmetric loops: ambient drift, breathing |
| `linear` | 0, 0, 1, 1 | Time made visible: progress bars, clock hands |

### Springs (`spring`, Motion's `visualDuration` and `bounce`)

| Token | visualDuration / bounce | Use |
|---|---|---|
| `press` | 0.18 s / 0.30 | Glass controls answering a press |
| `snappy` | 0.30 s / 0.15 | Toggles, selections, small layout shifts |
| `gentle` | 0.60 s / 0.10 | Panels, shared-element moves, overlays |
| `bouncy` | 0.50 s / 0.35 | Playful arrivals: bubbles, orbs, stickers |
| `float` | 1.20 s / 0.05 | Floating objects settling into place |

Each theme names its preferred spring (`motion.spring`): Midnight Echo floats, while Solar Echo and Prism bounce. Scenes take the theme's spring for "feel" moments and fixed tokens for functional ones.

Variants are in `motion/variants.ts`: `rise` (fade and lift) and `stagger(each, delayChildren)`.

## Pattern catalogue

Every motion capability requested in the creative direction, how it is built, and what it becomes under reduced motion. Status: ✅ built (Phase 1 or 2), ◻︎ planned for later phases.

| Pattern | Meaning | Implementation | Reduced motion |
|---|---|---|---|
| Spring animation ✅ | The interface answers | Motion springs from the tokens above | Instant state change |
| Number count-up ✅ | A quantity accumulates | `CountUp`: a pure function of the scene clock with an ease-out curve that never overshoots; tabular figures; the digits are `aria-hidden`, and the scene's `describe` sentence carries the exact value | The final number, shown at once |
| Staggered text reveal ✅ | The story speaks line by line | `RevealText`: words rise in from the scene clock; the container carries the full sentence for screen readers, the animated words are `aria-hidden` | The whole sentence fades in |
| Particle assembly and dispersion ✅ | Many becoming one (messages into a total) | Canvas 2D field (scene 2), seeded per year so replays match, drawn only when time or the split changes, count scaled by quality tier; parts into received and sent on demand | The gathered ring, static |
| Shared-element transition ✅ | Continuity: the same echo changes role | The persistent echo stage: one object whose pose (echo, gather, clock, orbits, emblem, fold) is a target reached by `stepStage` exponential easing. DOM elements (spheres, clock face, bubbles) are placed from the same geometry functions, so they meet the rings exactly. Interrupting a move (skip, back, replay) just retargets it | Geometry jumps to the pose; only opacity fades |
| Shape morphing ✅ (by pose) | The motif becomes a clock, orbits, an emblem | Ring parameters (radius, tilt, roll, centre) interpolate between poses; no path morphing was needed | Jump to the pose |
| Camera movement ◻︎ | Travelling through depth | Not used in Phase 2: an orthographic camera keeps the DOM and the rings aligned. Phase 6 option, driven in seconds and damped | Fixed camera |
| Object rotation ✅ | Objects that feel physical | The stage's idle swing and the orbiting spheres (≤ 10°/s), from elapsed time; stopped when paused or hidden | Still |
| Animated gradients ✅ | A living environment | CSS transforms of blurred light fields (`ambient` duration) | Still |
| Dynamic reflections ✅ | Glass catching light | Pointer-tracked specular (`--px`, `--py`) on buttons; a masked rim reflection on glass; a procedural environment map and iridescence on the WebGL rings | Static sheen |
| Parallax ◻︎ | Layers at different depths | Pointer-driven transforms, ≤ 12 px travel | None |
| Depth of field ◻︎ | Focus on what matters | Static blur on background layers (never animated); post-processing only if the frame budget allows | Unchanged (static) |
| Scene entrance and exit ✅ | Chapter breaks | `AnimatePresence` cross-fades scenes (keyed `index:visit`); the exiting scene's clock freezes | Opacity cross-fade |
| Interactive hover ✅ | Affordance | CSS transitions; specular highlight; scale ≤ 1.03 | Colour and outline only |
| Seamless colour transitions ✅ | Mood shifts between scenes and themes | Registered `@property` colours transition over `gentle` | Instant swap |

## Scene choreography template

A Wrapped scene moves through five beats. Phase 2's timings are in [WRAPPED_STORYBOARD.md](WRAPPED_STORYBOARD.md#phase-2-prototype) (sequence 6.5 to 8.5 s, then a 3.5 to 6 s hold).

| Beat | What happens | Typical tokens |
|---|---|---|
| 1. Arrival | The environment shifts: theme colours cross-fade, the echo carries over from the previous scene | `gentle`, shared element |
| 2. Setup | Scene objects enter, staggered | `slow`, `enter`, `bouncy` or `float` |
| 3. Reveal | The hero statistic or headline lands | `cinematic`, count-up |
| 4. Context | The narrative line and any comparison | `slow`, staggered text |
| 5. Invitation | Interactive elements become available; then a hold until autoplay advances or the user moves on | `snappy` |
| Exit | Elements leave or hand off to the next scene | `base`, `exit` |

## Ownership

| Concern | Owner | Must not |
|---|---|---|
| Component state, enter and exit, layout, shared elements, springs | **Motion** | Also animate the same property with CSS transitions |
| Scene sequences (beats within a scene) | **The scene clock** (a Motion `MotionValue` advanced by the player), mapped through `useTransform` and the pure curves in `scenes/kit/timeline.ts` | Use a second timeline library, unless an ADR replaces this approach |
| Ambient loops, hover feedback, theme colour cross-fades | **CSS** | Animate those properties from JavaScript as well |
| Camera, 3D objects, shader uniforms | **The echo stage renderer** (imperative three.js, or the SVG fallback), inside its canvas only ([ADR 0009](decisions/0009-echo-stage-renderer.md)) | Reach into DOM elements |
| Particles | The particle system's own clock | Share a DOM element with another owner |

GSAP was evaluated and is **not adopted**. Motion's sequencing covers Phase 2's needs, and GSAP's licence is the vendor's own "no charge" licence rather than an open-source one. Revisit it only if scene timelines need features Motion lacks (nested, labelled, scrubbable timelines) ([ADR 0004](decisions/0004-animation-library-ownership.md)).

## The scene clock (Phase 2)

Each scene receives `time`, a `MotionValue<number>` of seconds since the scene started. Only the player clock advances it (`requestAnimationFrame`, real elapsed time). Every visual value is `useTransform(time, t => …)` through `beat(t, start, length, curve)`. As a result:
- **pause** freezes the scene exactly, and resuming continues from the same frame;
- **a revisit** (back, progress jump, replay) mounts a new scene at `time = 0`;
- **120 Hz and 60 Hz** produce the same positions;
- **reduced motion** passes `reducedMotion`, and the scene renders final values with short fades.


- The provider sets Motion's `reducedMotion="always"` when reduced motion is on (from the system setting or the app override). Motion then skips transform and layout animation but keeps opacity, so state changes stay visible.
- CSS loops stop under `[data-reduce-motion="true"]`.
- Wrapped keeps autoplay (the user can pause), but scenes swap to their reduced variants: no camera moves, no parallax, no particle travel, no count-ups.
- Information is never removed, only the movement.

## Performance rules

- Animate `transform` and `opacity`. Layout changes go through Motion's layout animations, which use transforms.
- Never animate `backdrop-filter` or a blur radius. Never animate a large box shadow; fade a pseudo-element's opacity instead.
- Apply `will-change` only while an animation runs.
- Stop loops when a scene is inactive or the window is hidden. The 3D canvas renders on demand when nothing moves.
- Scenes own no timers. Everything is derived from the scene clock, which freezes on pause and on exit, so there is nothing to cancel.
- Targets and measurements: [PERFORMANCE.md](PERFORMANCE.md).

## Testing motion

- **Tokens** (in place): durations increase from `instant` to `epic`, curves are valid Béziers, springs settle, and the CSS mirror matches.
- **Components:** each reduced variant renders the final state (tests wrap the component in `MotionConfig reducedMotion="always"`).
- **Scenes (Phase 2, in place):** the player reducer's revisit and replay tests, seeded particle tests, stage convergence and frame-rate-independence tests, and player integration tests under reduced motion.
- **Performance (Phase 2, in place):** frame times measured during real playback ([PERFORMANCE.md](PERFORMANCE.md#phase-2-measurements-2026-12-19)).
