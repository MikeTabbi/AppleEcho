# Shaders (Phase 2, only where justified)

GLSL for the 3D layer: the ripple and refraction fields, glass caustics and particle sprites.

- Effects are time-based (`uTime` in seconds), never per-frame, so they run at the same speed at 60 Hz and 120 Hz (ProMotion).
- Each shader reads its colours from theme uniforms. No colour is hard-coded.
- Shaders must be cheap enough to hold 120 fps on the M5 Pro and degrade cleanly; see [docs/PERFORMANCE.md](../../../../docs/PERFORMANCE.md).
