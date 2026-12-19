# Project overview

## What AppleEcho is

AppleEcho is a privacy-first macOS app that turns a person's own iMessage, FaceTime and phone-call history into a personal story. Inspired by the annual recap format (Spotify Wrapped, Apple Music Replay) and by Apple's Liquid Glass design language, it reads data that already sits on the Mac, computes honest statistics locally, and presents them in two experiences:

| | AppleEcho Wrapped | AppleEcho Analytics |
|---|---|---|
| Purpose | The signature experience: a full-screen, interactive, cinematic recap of a year | A permanent, premium dashboard for exploring the same data at any time |
| Feel | Expressive, playful, memorable, worth sharing | Calm, precise, functional |
| Structure | A data-driven sequence of scenes (13 planned) | Sections: Overview, Messages, FaceTime, Phone Calls, Contacts, Group Chats, Trends, Wrapped, Settings |
| Priority | **First** | Second |

The goal is not a better-looking analytics app. The goal is an experience people look forward to every year.

## Principles

1. **Local and private by construction.** No cloud, no accounts, no paid APIs, and no communication data leaving the Mac. Apple's databases are read only from read-only copies and never modified. See [PRIVACY.md](PRIVACY.md).
2. **True numbers only.** Every statistic comes from a written definition ([METRIC_DEFINITIONS.md](METRIC_DEFINITIONS.md)) and a tested computation. A scene whose data is missing is skipped, never padded. Synthetic data is always labelled as synthetic.
3. **Motion with meaning.** Animation explains (assembling, comparing, revealing) rather than decorating ([MOTION_DESIGN.md](MOTION_DESIGN.md)).
4. **An original identity.** Echo Design is AppleEcho's own design system. It is inspired by translucent glass and environmental light, but it does not reproduce Apple or Spotify branding, and we never claim that CSS glass is Apple's Liquid Glass ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)).
5. **Accessible and calm when asked.** Reduced motion, reduced transparency and increased contrast are first-class, and every statistic has a screen-reader description.
6. **Phased and reviewable.** Eight phases with approval gates ([ROADMAP.md](../ROADMAP.md)), decisions recorded as ADRs ([decisions/](decisions/README.md)).

## Who it is for

One person on their own Mac, looking back on their own year. Every design choice assumes the data belongs to the person viewing it. The people in that data did not consent to being shown to anyone else. That is why exports hide names, numbers, emails and message text by default, and why nothing is shared automatically.

## What AppleEcho is not

- Not affiliated with, endorsed by, or sponsored by Apple Inc.
- Not a monitoring tool. It reads only the data of the Mac's own user, with that user's explicit permission.
- Not a psychological assessment. "Communication personality" archetypes are playful labels produced by transparent, deterministic rules that are shown to the user.
- Not a cloud service. Nothing in its core functions needs a network connection.

## Glossary

| Term | Meaning |
|---|---|
| **Echo Design** | AppleEcho's design system: themes, glass materials, type, motion, the echo motif. |
| **Echo motif** | The recurring visual: a core with interconnected, off-centre rings, like ripples spreading from a voice. It evolves through Wrapped. |
| **Scene** | One step of the Wrapped story, with its own composition and motion. |
| **Story engine** | Pure TypeScript that decides which scenes a year earns and in what order. |
| **Story plan** | The engine's output: an ordered list of scenes with their data. |
| **Synthetic dataset** | Deterministic, fictional data from `make synth`, used for all development until Phase 3. |
| **Planted storyline** | A pattern deliberately placed in the synthetic data (a 214-day streak, a marathon call) so scenes and metrics can be tested against known answers. |
| **Snapshot** | A private, read-only copy of an Apple database made for analysis. The original is never opened for writing. |
| **Phase gate** | The approval checkpoint between roadmap phases. |
