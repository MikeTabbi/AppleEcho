# 0004. Animation libraries: Motion now, 3D by measurement, one owner per property

**Status:** Accepted · **Date:** 2026-12-19

## Context
The creative direction asks to evaluate Motion, GSAP, Three.js, React Three Fiber, CSS and SVG filters, WebGL shaders and Recharts "where justified". It also says: no unnecessary dependencies; the simplest technology for each effect; check licence, compatibility, size and performance first; and never let two animation libraries control the same properties.

## Decision

| Library | Version checked | Licence | Decision |
|---|---|---|---|
| **Motion** (`motion`) | 15.0.3 | MIT | **Adopted (Phase 1).** Owns component, layout, shared-element and spring animation, and Phase 2 scene sequences. |
| **Three.js** (`three`) | 0.187.0 | MIT | **Decide in Phase 2** with the depth scene, by measured cost against a CSS or SVG depth treatment. If adopted, it is lazy-loaded only. |
| **React Three Fiber** (`@react-three/fiber`) | 9.8.2 (peer React ≥19 <19.4, compatible with 19.3.1) | MIT | Same decision as Three.js. |
| **drei** (`@react-three/drei`) | 10.7.9 | MIT | Only the helpers actually used, if R3F is adopted. |
| **GSAP** (`gsap`) | 3.15.1 | GreenSock "Standard 'no charge' license", proprietary (not OSI) | **Not adopted.** Motion's sequences cover the prototype. Reconsider only through a new ADR if scenes need nested, labelled, scrubbable timelines. |
| **Recharts** | 3.11.3 | MIT | **Phase 5** (dashboard charts). Not needed before then. |
| CSS and SVG | — | — | Glass, ambient light, the motif, hover and theme cross-fades (Phase 1). |
| WebGL shaders | — | — | Only for effects CSS cannot do in WebKit (refraction), inside the shared canvas. |

The versions and licences above were checked from the npm registry on 2026-12-19. Bundle cost is measured when a library is introduced and recorded in [PERFORMANCE.md](../PERFORMANCE.md).

**Ownership rule:** one owner per property. Motion owns DOM component state, layout and sequences. CSS owns ambient loops, hover and colour cross-fades. The echo stage's renderer (imperative three.js, or the SVG fallback) owns everything inside its single canvas: [0009](0009-echo-stage-renderer.md) measured React Three Fiber and did not adopt it. Particle systems own their own surface. See the table in [MOTION_DESIGN.md](../MOTION_DESIGN.md#ownership).

## Consequences
- One fewer large dependency and one fewer licence to review.
- If Motion's sequencing proves limiting in Phase 2, adopting GSAP means moving all scene timelines to it (one owner), not mixing the two.
- The 3D decision is evidence-based and recorded in Phase 2.

## Alternatives considered
- **Adopt everything up front:** contradicts "no unnecessary dependencies", and makes property conflicts likely.
- **GSAP for everything:** a strong timeline engine, but its licence is not open source and React integration is less natural than Motion's for state-driven UI.
