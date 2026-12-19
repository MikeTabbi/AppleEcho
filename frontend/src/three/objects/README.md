# 3D objects (Phase 2, only where justified)

React Three Fiber components for scenes that genuinely need depth, such as the echo field behind the opening scene.

- One persistent `<Canvas>` for the whole story. Scenes swap what is inside it and never mount a new WebGL context.
- Lazy-loaded, so the dashboard never downloads three.js.
- Every object has a 2D fallback for reduced motion, a lost WebGL context, and exports.
- Not installed yet; see [ADR 0004](../../../../docs/decisions/0004-animation-library-ownership.md).
