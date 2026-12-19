> **Source document — preserved verbatim.**
> The project owner's requirements for AppleEcho, supplied on 2026-12-19 together with
> [CREATIVE_DIRECTION.md](CREATIVE_DIRECTION.md). Everything below the line is the original text, unedited.
> Its phase plan is tracked in [ROADMAP.md](../../ROADMAP.md); interpretations and decisions live in the other
> documents in `docs/`, never here.

---

Stop searching for previous AppleEcho files, repositories, conversations, or documentation.

AppleEcho is a completely new project. The current working directory is correct, and it is intentionally empty.

The previous creative direction document describes the intended product, not an existing implementation.

Use that document as the foundation for this new project, along with the following requirements.

# Project: AppleEcho

AppleEcho is a privacy-first macOS communication analytics application inspired by Spotify Wrapped, Apple Music Replay, and Apple's Liquid Glass design language.

Its primary purpose is to transform iMessage, FaceTime, and phone call statistics into an immersive, cinematic, interactive annual slideshow.

Its secondary purpose is to provide a permanent communication analytics dashboard.

## Technology stack

- Python
- FastAPI
- SQLite
- React
- TypeScript
- Vite
- Tailwind CSS
- Motion / Framer Motion
- Three.js and React Three Fiber where justified
- GSAP where justified
- Recharts
- Lucide icons
- Pytest
- Vitest
- Git

Evaluate Tauri for future standalone macOS packaging.

Use project-local dependencies and isolated development environments.

## Development roadmap

### Phase 1 — Project foundation

- Inspect the development environment.
- Initialize the Git repository.
- Establish the backend and frontend.
- Configure dependencies.
- Create the project structure.
- Establish the design system.
- Create synthetic communication data.
- Establish testing infrastructure.
- Create persistent project documentation.

### Phase 2 — Interactive Wrapped prototype

Build an immersive, full-screen, six-scene interactive slideshow using synthetic data.

Include:

1. Cinematic animated opening.
2. Total messages reveal.
3. FaceTime duration reveal.
4. Top contacts reveal.
5. Communication personality reveal.
6. Animated annual summary.

Prioritize visual quality and originality.

Implement Liquid Glass-inspired navigation, animated gradients, three-dimensional or depth-based objects, fluid scene transitions, animated typography, interactive statistics, and a recognizable echo/ripple visual motif.

This experience must feel like a premium consumer application rather than a traditional analytics dashboard.

### Phase 3 — Apple data extraction

Investigate and validate read-only access to:

- ~/Library/Messages/chat.db
- ~/Library/Application Support/CallHistoryDB/CallHistory.storedata
- Apple Contacts through permission-aware local integration.

Validate database schemas, available historical records, permissions, and supported metrics.

Do not access actual communication records until I explicitly authorize it.

### Phase 4 — Data normalization and analytics

Develop the processing engine for:

- Messages sent and received.
- Most contacted individuals.
- FaceTime duration and frequency.
- Phone call statistics.
- Communication streaks.
- Group chat statistics.
- Communication activity patterns.
- Contact-specific analytics.
- Historical comparisons.
- Optional emoji and text analytics.

Implement accurate metric definitions, data coverage reporting, and automated tests.

### Phase 5 — Analytics dashboard

Create the permanent AppleEcho dashboard with:

- Overview
- Messages
- FaceTime
- Phone Calls
- Contacts
- Group Chats
- Trends
- Wrapped
- Settings

### Phase 6 — Complete Wrapped experience

Expand the visual prototype into the full cinematic annual experience described in my original creative direction document.

Connect the story engine to validated analytics data.

Support interactive navigation, personalized slides, dynamic themes, accessibility, and privacy-aware shareable graphics.

### Phase 7 — Advanced personalization

Implement individual contact recaps, additional visual themes, historical comparisons, communication archetypes, and optional advanced on-device analytics.

### Phase 8 — Desktop packaging and release

Package AppleEcho as a standalone macOS application.

Address permissions, performance, security, accessibility, installation, code signing, and distribution.

## Project documentation

Create:

- CLAUDE.md
- README.md
- ROADMAP.md
- docs/PROJECT_OVERVIEW.md
- docs/ARCHITECTURE.md
- docs/DEVELOPMENT_LOG.md
- docs/PRIVACY.md
- docs/DESIGN_SYSTEM.md
- docs/MOTION_DESIGN.md
- docs/WRAPPED_STORYBOARD.md
- docs/WRAPPED_ARCHITECTURE.md
- docs/METRIC_DEFINITIONS.md
- docs/PERFORMANCE.md

Preserve the complete creative direction document I previously provided within the project documentation.

Use CLAUDE.md to maintain persistent development instructions across future Claude Code sessions.

## Non-negotiable requirements

- Local-first architecture.
- No mandatory cloud infrastructure.
- No paid APIs.
- No external transmission of private communication data.
- Never modify Apple's original databases.
- Never commit private communication data to Git.
- Use synthetic data for initial development.
- Do not fabricate statistics or testing results.
- Do not access private Apple databases without my explicit authorization.
- Do not imply official affiliation with Apple.
- Maintain modular, testable, documented code.
- Prioritize the interactive Wrapped experience.
- Preserve all previously supplied creative direction requirements.

## Begin development

Start Phase 1 now.

Inspect the environment, present a concise implementation plan, and initialize the project.

There is no previous implementation to recover. Do not search external accounts or workspaces for one.

After completing Phase 1, run the necessary tests, update the documentation, summarize your implementation, and stop for my approval before beginning Phase 2.
