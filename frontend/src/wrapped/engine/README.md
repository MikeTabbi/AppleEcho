# Story engine (Phase 2)

Turns computed metrics into an ordered list of scenes: which scenes a year earns, in what order, and with what copy. It is plain TypeScript with no React, so it can be unit-tested without a browser.

- Input: a typed `WrappedInput` (metrics plus provenance). Output: a `StoryPlan` (scenes, each with typed props and a reason it was chosen).
- A scene whose data is missing or too thin is dropped. The engine never invents a number to fill it.
- Contract and state machine: [docs/WRAPPED_ARCHITECTURE.md](../../../../docs/WRAPPED_ARCHITECTURE.md).
