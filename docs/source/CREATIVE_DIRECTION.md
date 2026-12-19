> **Source document — preserved verbatim.**
> Supplied by the project owner on 2026-12-19, before any code existed. Everything below the line is the
> original text, unedited. Two later clarifications from the owner apply when reading it:
> (1) AppleEcho is a new project, so wording such as "existing", "update" and "original development plan" refers
> to the intended product, not to earlier files; (2) the phase numbering in [PROJECT_BRIEF.md](PROJECT_BRIEF.md)
> and [ROADMAP.md](../../ROADMAP.md) is authoritative. The section "12. Build an early visual prototype" is Phase 2.
> Interpretations and decisions live in the other documents in `docs/`, never here.

---

# AppleEcho — Creative Direction and Interactive Wrapped Experience

Update the existing AppleEcho project requirements, ROADMAP.md, CLAUDE.md, and relevant architecture documentation to incorporate the following creative direction.

These instructions extend the original development plan rather than replace it.

## 1. Product vision

AppleEcho must not simply be a communication analytics dashboard.

Its signature feature should be an immersive, cinematic, interactive annual communication recap inspired by Spotify Wrapped, Apple Music Replay, Apple's Liquid Glass design language, and modern motion graphics.

The experience should transform communication statistics into a visually compelling personal story.

The application has two distinct experiences:

- AppleEcho Analytics: a functional, premium communication analytics dashboard.
- AppleEcho Wrapped: a full-screen, interactive, animated storytelling experience.

Prioritize making AppleEcho Wrapped memorable, expressive, polished, and shareable.

## 2. Visual identity

Develop an original AppleEcho design system called Echo Design.

Its visual identity should incorporate:

- Liquid Glass-inspired interface controls.
- Translucent materials.
- Refracted light.
- Dynamic reflections.
- Animated mesh gradients.
- Floating three-dimensional objects.
- Soft environmental lighting.
- Layered visual depth.
- Cinematic typography.
- Organic shapes.
- Fluid movement.
- Subtle textures.
- Carefully controlled color transitions.

Create a recognizable visual motif based on echoes, ripples, waves, and interconnected circles.

This motif should evolve throughout the Wrapped experience and serve as a recognizable element of AppleEcho's identity.

Avoid generic administrative dashboard styling, excessive gradients, repetitive card layouts, and excessive glass effects that reduce readability.

Do not directly reproduce Apple or Spotify branding.

## 3. Expanded frontend technologies

Retain the existing React and TypeScript architecture.

Evaluate and introduce the following technologies where justified:

- Motion / Framer Motion for component animations, spring physics, and layout transitions.
- GSAP for coordinated cinematic animation timelines.
- Three.js for three-dimensional rendering.
- React Three Fiber for reusable React-based 3D scenes.
- CSS and SVG filters for lightweight glass effects.
- WebGL shaders for advanced refraction and lighting when necessary.
- Recharts for analytical charts.

Do not introduce unnecessary dependencies.

Choose the simplest rendering technology capable of producing each intended effect.

Avoid having multiple animation libraries control the same properties simultaneously.

Evaluate dependency licenses, compatibility, bundle size, and performance before introducing them.

Investigate native SwiftUI Liquid Glass as a possible future desktop implementation.

Do not claim CSS-based glass effects are identical to Apple's native Liquid Glass.

## 4. Motion design system

Create a centralized and reusable motion design system.

Support:

- Spring-based animations.
- Number count-up animations.
- Staggered text reveals.
- Particle assembly and dispersion.
- Shared-element transitions.
- Shape morphing.
- Camera movements.
- Object rotation.
- Animated gradients.
- Dynamic reflections.
- Parallax.
- Depth of field.
- Scene entrance and exit animations.
- Interactive hover effects.
- Seamless color transitions.

Motion should communicate meaning, not simply decorate the interface.

Establish reusable animation durations, easing curves, spring presets, and transition patterns.

Each Wrapped slide must have a distinct visual composition and meaningful animation sequence.

Avoid repetitive slides that simply replace a number or title inside the same layout.

## 5. Wrapped story engine

Develop a modular, data-driven story engine.

Each story should support:

- Unique identifier.
- Story category.
- Required analytics data.
- Title.
- Narrative text.
- Scene component.
- Animation sequence.
- Theme.
- Duration.
- Interactive elements.
- Accessibility fallback.
- Export configuration.
- Eligibility conditions.

The engine should dynamically assemble a personalized slideshow based on the user's available communication data.

Skip stories when required information is unavailable.

Never generate fabricated statistics.

Support deterministic scene ordering and replay behavior.

Animations should reset correctly when revisiting a slide.

## 6. Proposed cinematic story sequence

### Scene 1 — Your Echo Begins

Introduce the selected year through a cinematic opening.

Show a floating, translucent echo-shaped object composed of interconnected rings.

Use environmental lighting, slowly moving gradients, animated ripples, and elegant typography.

Reveal the selected year and provide an interactive glass button to begin.

### Scene 2 — A Year of Conversations

Display animated message bubbles entering the scene.

Particles or bubbles gradually assemble into the total number of messages exchanged.

Reveal the statistic using animated typography.

### Scene 3 — Sent and Received

Transform the previous scene into two contrasting flows representing outgoing and incoming messages.

Use animated proportions and interactive breakdowns.

### Scene 4 — Your Inner Circle

Display the user's top contacts as floating glass spheres or circles.

Scale their visual prominence according to communication frequency.

Allow the user to select a contact to reveal additional statistics.

### Scene 5 — Your FaceTime Era

Transform the central echo object into a clock, video-call-inspired object, or animated time visualization.

Reveal total FaceTime hours and call count.

Translate the duration into an understandable comparison.

### Scene 6 — Basically a Podcast

Reveal the longest FaceTime call through a cinematic timeline or rotating clock.

Allow the user to reveal additional details locally.

### Scene 7 — Absolute Chaos

Represent the most active group chat using multiple animated communication bubbles and participant circles.

Use playful movement while maintaining readability.

### Scene 8 — Never Missed a Beat

Reveal the longest communication streak.

Animate a calendar or sequential illuminated tiles.

### Scene 9 — When Your World Was Awake

Display communication activity using an animated 24-hour clock or interactive heatmap.

Transition between daylight and nighttime environments based on the user's actual communication patterns.

### Scene 10 — Your Favorite Emoji

Display animated three-dimensional or stylized emoji objects where text analytics are enabled.

Skip this scene if the user has not authorized the necessary content analysis.

### Scene 11 — Your Communication Personality

Assign a playful communication archetype using transparent, deterministic analytics rules.

Potential classifications include:

- The Night Owl
- The Storyteller
- The FaceTimer
- The Social Butterfly
- The Minimalist
- The Loyalist
- The Comedian
- The Double Texter

Each classification should have its own visual theme and animation.

Do not present these classifications as psychological diagnoses or definitive personality assessments.

### Scene 12 — Your Year in Numbers

Present a visually cohesive summary of the user's most important communication statistics.

Include customizable options for hiding sensitive information.

### Scene 13 — Share Your Echo

Generate a polished, shareable annual recap.

Allow users to customize the theme, included statistics, layout, and contact anonymity.

Finish with a memorable closing animation that returns to the original echo motif.

## 7. Interactive presentation controls

The Wrapped experience must support:

- Full-screen presentation.
- Automatic and manual playback.
- Previous and next navigation.
- Keyboard arrow navigation.
- Touch and trackpad gestures where supported.
- Pause and resume.
- Replay.
- Exit presentation.
- Interactive progress indicators.
- Year selection.
- Contact drill-downs.
- Optional sound effects.
- Reduced-motion mode.

Keep navigation controls visually minimal and use translucent glass-inspired materials.

Automatically pause progression while users interact with detailed statistics.

Preserve playback position when opening and closing an interactive overlay.

## 8. Dynamic visual themes

Create reusable themes that can be selected manually or assigned according to specific story categories.

Initial themes:

- Echo Aurora: blue, purple, cyan, atmospheric gradients.
- Midnight Echo: black, navy, silver, cinematic lighting.
- Emerald Flow: green, teal, fluid reflections.
- Solar Echo: orange, amber, warm lighting.
- Prism: iridescent colors and optical effects.
- Frost: white, pale blue, translucent crystalline materials.

Themes should define colors, typography, lighting, material properties, background effects, particle behavior, and animation presets.

Avoid encoding theme behavior directly into individual slide components.

## 9. Sound design

Investigate optional local audio effects that complement the animation sequences.

Potential sounds include:

- Soft glass chimes.
- Subtle transition sounds.
- Ripple effects.
- Milestone sounds.
- Ambient background textures.

Audio must be optional and muted by default.

Use original, appropriately licensed, or procedurally generated audio assets.

Do not use copyrighted Spotify or Apple Music audio assets without permission.

## 10. Shareable content

Support exporting:

- Individual story slides as PNG.
- Annual recap summary graphics.
- Individual contact recap graphics.
- Vertical 9:16 social media graphics.
- Square 1:1 graphics.
- Landscape 16:9 graphics.

Investigate animated video export as a future feature.

All exported graphics must have accurate statistics and consistent visual composition.

Implement a privacy preview before export.

Default to hiding contact names, phone numbers, email addresses, and message content.

Do not automatically publish or share any content.

## 11. Performance and accessibility

Target smooth animation performance on Apple Silicon Macs.

Aim for 60 frames per second during normal playback where feasible.

Implement:

- Lazy loading of 3D scenes.
- GPU resource cleanup.
- Animation cancellation.
- Adaptive rendering quality.
- Efficient particle counts.
- Device pixel ratio limits where appropriate.
- Reduced-motion alternatives.
- Reduced-transparency alternatives.
- High-contrast text.
- Keyboard accessibility.
- Screen reader-friendly statistic descriptions.
- Fallback scenes when WebGL is unavailable.

Avoid unnecessary CPU and GPU usage when the application is idle or minimized.

Measure performance on the actual development hardware.

## 12. Build an early visual prototype

Before fully implementing the Wrapped experience, create a small standalone visual prototype using fictional communication statistics.

The prototype should include:

1. Animated opening scene.
2. Total messages reveal.
3. FaceTime duration reveal.
4. Top contacts reveal.
5. Communication personality reveal.
6. Final summary.

Implement reusable glass-inspired navigation controls.

Demonstrate at least one shared-element transition, one animated number reveal, one interactive statistic, and one three-dimensional or depth-based visual scene.

Use synthetic data only.

Evaluate visual quality, performance, accessibility, and technical complexity.

Present the prototype for review before expanding it into the complete Wrapped experience.

## 13. Development organization

Create or update:

- docs/DESIGN_SYSTEM.md
- docs/MOTION_DESIGN.md
- docs/WRAPPED_STORYBOARD.md
- docs/WRAPPED_ARCHITECTURE.md
- docs/PERFORMANCE.md

Maintain modular directories for:

- Design tokens.
- Themes.
- Glass materials.
- Animation presets.
- Story engine.
- Story scenes.
- 3D objects.
- Shaders.
- Particle effects.
- Audio.
- Export components.

Document significant architectural decisions.

## Final instructions

The goal is not merely to make an analytics application look attractive.

The goal is to create an immersive personal experience that users genuinely look forward to revisiting every year.

Update the roadmap to include an early Wrapped visual prototype.

Preserve all existing privacy, security, data accuracy, and phased development requirements.

If Phase 1 is currently in progress, finish the authorized phase before starting the prototype.

Explain the revised creative direction, architecture, rendering strategy, potential technical limitations, and proposed implementation sequence.

Do not access real communication data while building the visual prototype.
