# Story scenes (Phase 2)

One folder per scene, for example `total-messages/`. A scene is a React component that receives typed props from the story engine. It never fetches data or computes metrics itself.

- Each scene declares its timeline (enter, hold, exit), what it does under reduced motion, and its export composition.
- Names, numbers and message text pass through the privacy layer before they reach a scene.
- Storyboard: [docs/WRAPPED_STORYBOARD.md](../../../../docs/WRAPPED_STORYBOARD.md). Motion rules: [docs/MOTION_DESIGN.md](../../../../docs/MOTION_DESIGN.md).
