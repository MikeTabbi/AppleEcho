# AppleEcho Wrapped: storyboard

The 13 scenes of the full experience (Phase 6) and the six-scene prototype (Phase 2). The scene list and intent come from the creative direction ([§6](source/CREATIVE_DIRECTION.md)). This document adds the data each scene needs, when it is skipped, and how it moves. Metric ids refer to [METRIC_DEFINITIONS.md](METRIC_DEFINITIONS.md). Engine and player behaviour are in [WRAPPED_ARCHITECTURE.md](WRAPPED_ARCHITECTURE.md).

## Story rules

- **Data decides.** A scene appears only when its required metrics exist and pass its eligibility rule. Missing data skips the scene and is never filled in or approximated.
- **Every scene looks different.** Each has its own composition and motion sequence; none is "the same card with a new number".
- **One motif, evolving.** The echo object carries from scene to scene and changes role (see "Motif" in each scene).
- **Private on screen, more private in exports.** Names appear on screen for the user, but exports hide names, numbers, emails and message text by default.
- **Every statistic has words.** Each scene provides a screen-reader sentence with the real values.
- **Themes are assigned by data, not by code.** The theme column below is a default in the story definition, and the user can override it.

## Narrative arc

Arrival (1) → how much (2) → balance (3) → people (4) → voices and faces (5, 6) → groups (7) → consistency (8) → rhythm (9) → expression (10) → identity (11) → the whole year (12) → keep and share (13).

---

### Scene 1: Your Echo Begins
- **Purpose:** A cinematic threshold that sets the year.
- **Data:** `year`; `coverage` (the year must have events). **Eligibility:** always shown when the year has any data.
- **Composition:** A floating, translucent echo object of interconnected rings in soft environmental light, with slowly moving ambient gradients. The year arrives in hero type. A glass "Begin" button.
- **Motion:** Light rises (`epic`) → rings assemble around the core with `float` springs → ripples travel outward (`ripple`) → the year reveals, its width axis widening → the button fades in.
- **Interaction:** Begin (Enter or Space); year selection if several years have data.
- **Motif:** The echo, whole and three-dimensional.
- **Theme:** Echo Aurora. **Reduced motion:** a static composition; the year and button fade in.
- **Screen reader:** "AppleEcho Wrapped, 2026. Press Begin to start."

### Scene 2: A Year of Conversations
- **Data:** `messages.total`. **Eligibility:** total > 0.
- **Composition:** Message bubbles drift in from the edges and gather, then **particles assemble into the digits** of the total.
- **Motion:** The echo core becomes the first bubble (**shared element**) → bubbles stream in (`bouncy`) → they condense into particles → the number counts up (`cinematic`) → the narrative line ("messages, back and forth") rises.
- **Interaction:** None required; hover a bubble for a soft chime when sound is on.
- **Motif:** The rings shed bubbles.
- **Theme:** Echo Aurora. **Reduced motion:** a static field of bubbles; the number fades in.
- **Screen reader:** "You exchanged 17,809 messages in 2026." (synthetic example)

### Scene 3: Sent and Received
- **Data:** `messages.sent`, `messages.received`. **Eligibility:** both > 0.
- **Composition:** The previous scene's mass **splits into two flows**, outgoing and incoming, whose widths are proportional to the counts.
- **Motion:** A split (`gentle`) → flows stream at proportional speeds → the percentages settle.
- **Interaction:** A breakdown by service (iMessage, SMS, RCS) and by month, on hover or focus.
- **Motif:** The echo becomes two currents.
- **Theme:** Emerald Flow. **Reduced motion:** two static proportional bars.
- **Screen reader:** "You sent 7,952 and received 9,857, 45% and 55%." (synthetic example)

### Scene 4: Your Inner Circle
- **Data:** `contacts.top` (up to 5), `contacts.detail`. **Eligibility:** at least 3 contacts with two-way conversation.
- **Composition:** Top contacts as **floating glass spheres** whose size encodes frequency, orbiting the echo core.
- **Motion:** Spheres arrive in rank order, staggered with `float` → settle into orbits → a gentle parallax responds to the pointer.
- **Interaction:** **Select a sphere** to open a drill-down (messages each way, calls, FaceTime time, longest streak, busiest month). Playback pauses, and closing the drill-down resumes at the same position.
- **Motif:** The rings become orbits.
- **Theme:** Prism. **Reduced motion:** a static ranked arrangement.
- **Privacy:** Names are shown to the user on screen, and the export default is initials.
- **Screen reader:** A ranked list with counts, then "Select a contact for details."

### Scene 5: Your FaceTime Era
- **Data:** `facetime.total_seconds`, `facetime.calls`. **Eligibility:** at least 1 answered FaceTime call.
- **Composition:** The echo **becomes a clock** or a video-call object; hours accumulate on the dial.
- **Motion:** Rings morph into a clock face (shape morph) → the hands sweep through the year (`linear`) → hours count up → a comparison appears.
- **Interaction:** Toggle between video and audio.
- **Comparison:** Computed from the true value with a fixed reference ([METRIC_DEFINITIONS.md](METRIC_DEFINITIONS.md#comparisons)), for example "155.3 hours, about 6.5 days of nonstop calls" (synthetic 2026).
- **Theme:** Midnight Echo. **Reduced motion:** a static dial with the final values.

### Scene 6: Basically a Podcast
- **Data:** `facetime.longest_call`. **Eligibility:** longest answered FaceTime call ≥ 60 minutes.
- **Composition:** A **cinematic timeline or rotating clock** traces the longest call from start to end.
- **Motion:** A ring unrolls into a timeline → a marker travels the call's duration, accelerated → the duration lands ("4 h 47 min 12 s" in the synthetic data, 18 July 2026, 21:12).
- **Interaction:** "Reveal details" shows the contact and date. These are hidden by default and revealed locally on request.
- **Theme:** Midnight Echo. **Reduced motion:** a static timeline with labels.

### Scene 7: Absolute Chaos
- **Data:** `groups.most_active`. **Eligibility:** a group conversation with at least 100 messages in the year.
- **Composition:** **Many animated bubbles and participant circles** jostling around the group's title. Playful, but the numbers stay on glass so they remain readable.
- **Motion:** Bubbles burst in (`bouncy`) → participant circles bounce off each other → the message count and your share settle on a glass panel.
- **Interaction:** Hover a participant circle to see their share. Names are masked by default in exports.
- **Theme:** Solar Echo. **Reduced motion:** a static cluster.

### Scene 8: Never Missed a Beat
- **Data:** `streak.longest`. **Eligibility:** longest streak ≥ 7 days.
- **Composition:** A **calendar of tiles that light up in sequence**, one per day of the streak.
- **Motion:** Ring segments flatten into tiles → tiles illuminate in order, accelerating → the streak length lands (214 days in the synthetic data, starting 9 February 2026).
- **Interaction:** Scrub along the calendar to see the dates.
- **Theme:** Emerald Flow. **Reduced motion:** a static calendar with the streak highlighted.

### Scene 9: When Your World Was Awake
- **Data:** `activity.by_hour`, `activity.peak_hour`, `activity.night_share`. **Eligibility:** at least 100 events in the year.
- **Composition:** An **animated 24-hour dial or interactive heatmap**. The environment moves between **daylight and night** according to when the user was actually active.
- **Motion:** The ring becomes a 24-hour dial → activity rises around it → the scene's light shifts toward the peak hour (Frost for day, Midnight Echo for night).
- **Interaction:** Hover or scrub hours, and toggle weekdays and weekends.
- **Theme:** Dynamic (Frost ↔ Midnight Echo). **Reduced motion:** a static dial; the theme is set once, with no transition.

### Scene 10: Your Favorite Emoji
- **Data:** `emoji.top`. **Eligibility:** **text analytics enabled by the user**, and at least 20 emoji sent. Otherwise the scene is skipped silently.
- **Composition:** Stylized emoji objects (the system emoji font rendered as glass-backed tokens, never copied artwork) orbiting the core.
- **Motion:** Emoji float up with `bouncy` → the favourite rises to the centre → its count lands.
- **Theme:** Prism. **Reduced motion:** a static ranked row.

### Scene 11: Your Communication Personality
- **Data:** archetype inputs (see [Archetypes](#communication-archetypes)). **Eligibility:** at least one archetype clears its threshold. If none does, the scene is skipped rather than forced.
- **Composition:** The archetype's emblem forms inside the rings, and each archetype has its own theme and motion. **The rule and the user's real value are shown** ("38% of your messages were sent after 10 pm").
- **Disclaimer, always visible:** "A playful label from simple counting rules, not a personality assessment."
- **Reduced motion:** The emblem appears without assembly.

### Scene 12: Your Year in Numbers
- **Data:** The highlights of the scenes shown. **Eligibility:** always shown when at least 3 scenes played.
- **Composition:** A cohesive summary. Each hero number from earlier scenes **shrinks into its place** in the summary (shared elements), framed by the rings.
- **Interaction:** **Hide sensitive information:** toggles for names, exact numbers (rounded instead) and individual dates.
- **Reduced motion:** The summary fades in, already assembled.

### Scene 13: Share Your Echo
- **Data:** The summary and the user's export choices.
- **Composition:** A polished recap card with customizable theme, included statistics, layout (9:16, 1:1, 16:9) and **contact anonymity**. A **privacy preview** shows exactly what will be saved.
- **Ending:** A closing animation folds everything **back into the original echo mark**, which pings once and rests.
- **Rules:** Saving is local and explicit. Nothing is posted or shared automatically. See [WRAPPED_ARCHITECTURE.md](WRAPPED_ARCHITECTURE.md#exports).

---

## Phase 2 prototype

Six scenes on synthetic data only. They evaluate visual quality, performance, accessibility and technical complexity before the full build. **As built (2026-12-19):**

| # | Scene (id) | Storyboard | Theme | Stage pose | Sequence + hold | What it does |
|---|---|---|---|---|---|---|
| 1 | Echo Begins (`echo-begins`) | Scene 1 | Echo Aurora | `echo` | 6.5 + 3.5 s | The 3D echo floats in from a veil, the year arrives digit by digit, then "Every conversation. Every connection. Your year, reflected." and a glass **Begin** button, a year picker and a synthetic-data note. It waits for Begin; on Replay it advances by itself. |
| 2 | A Year of Conversations (`year-of-conversations`) | Scene 2 | Echo Aurora | `gather` | 8.5 + 4 s | **Shared element:** the stage core shrinks as the first message bubble appears, the rings gather into a ring of particles, and 14 bubbles converge. The total counts up. **Interactive statistic:** selecting the number parts the particles into received (left) and sent (right) with exact counts and shares, and pauses the story. |
| 3 | FaceTime Era (`facetime-era`) | Scene 5 | Emerald Flow | `clock` | 8.5 + 4.5 s | The rings become a clock face. A spiral draws one turn per 24 hours of calls (6.5 turns for 155.3 h) while the hands sweep and the hours count up. Then "About 6.5 days of nonstop calls" (an exact ratio; the unit is chosen by rule) and the exact duration. Chips open video/audio splits and the longest call (date, time, person). |
| 4 | Your Inner Circle (`inner-circle`) | Scene 4 | Prism | `orbits` | 7.5 + 5 s | The rings tilt into orbits and five glass spheres arrive from fifth to first. Size encodes messages exchanged. Rank 1 rides the middle orbit, so position never implies closeness, and the caption says so. Selecting a person opens a drill-down (messages sent and received, share, FaceTime, phone, days in touch, longest streak, busiest month) and pauses. On phones the names are a ranked list under the orbits. |
| 5 | Communication Personality (`communication-personality`) | Scene 11 | By archetype (FaceTimer: Solar Echo) | `emblem` | 6.5 + 6 s | An environment per archetype around the stage emblem (FaceTimer: a lens with orbiting call tiles). Then the name, a line of voice, the disclaimer, the rule with the user's value and strength, any other qualifying archetypes, an hour-of-day dial, and a "See every rule" dialog listing every rule and its status. |
| 6 | Your Year in Numbers (`year-in-numbers`) | Scene 12 | Midnight Echo | `fold` | 6.5 + 0 s | An editorial layout: a large hero total with the sent/received split, then FaceTime, the longest streak, the top person and the busiest hour as typeset lines. The rings fold into a small echo mark in the corner, and the scene closes with "Every connection leaves an echo." Buttons: Replay, Export preview (labelled "Preview only"; names replaced by "Contact A/B" unless shown), Overview, and year selection. |

**Required demonstrations:**
- **Shared element:** the echo stage persists across all six scenes and changes pose each time (core into bubble, rings into clock, orbits, emblem, corner mark). It is stable under skip, back, pause and replay because poses are targets reached by time-based easing, not keyframes (tested in `rings.test.ts`).
- **Number reveal:** scenes 2, 3 and 6.
- **Interactive statistics:** scenes 2, 3, 4 and 5.
- **3D:** the WebGL echo stage, with an SVG fallback.

**Differences from the plan above:**
- **Scene 3 uses Emerald Flow** (green and teal light, as the brief asks for FaceTime). The FaceTimer's personality environment uses Solar Echo, so the two FaceTime moments look different.
- **Only The FaceTimer's environment appears with real values.** The synthetic data makes The FaceTimer win in both years. Environments for the Night Owl, Social Butterfly, Loyalist and Double Texter exist and are covered by type checks, but were not reviewed on screen. The text-based archetypes use a quiet shared environment, because text analytics is off.
- **No sound.** Sound was not implemented in Phase 2, so the player has no sound toggle.

Navigation in the prototype:
- glass controls: previous, play/pause, next, replay, and a scene-theme select;
- an interactive progress bar, a year picker, and exit;
- keys: arrows, Page Up/Down, Space, Home and Escape;
- touch and trackpad swipes, and a full-screen toggle.

## Communication archetypes

Deterministic rules over the user's own data for one calendar year. **Thresholds are drafts.** They will be reviewed in Phase 4 against the planted synthetic patterns and, with the owner's authorization, real distributions. Archetypes marked **text** need the user's text-analytics consent; without it they are not computed.

| Archetype | Rule (draft) | Needs | Theme and motion idea |
|---|---|---|---|
| **The Night Owl** | ≥ 30% of the messages you sent were sent 22:00–04:59 local time | metadata | Midnight Echo; a moonlit echo with slow twinkles |
| **The Storyteller** | Median length of your sent messages ≥ 120 characters | **text** | Solar Echo; words ribbon outward from the core |
| **The FaceTimer** | Answered FaceTime ≥ 104 hours in the year (2 hours a week) | metadata | Solar Echo (as built; Echo Aurora is used by scenes 1 and 2); rings become a lens and call tiles |
| **The Social Butterfly** | Two-way conversations (at least one message each way) with ≥ 30 people | metadata | Prism; many small orbs flutter around the core |
| **The Minimalist** | Median length of your sent messages ≤ 20 characters | **text** | Frost; a single clean ring and generous space |
| **The Loyalist** | Your top 3 contacts account for ≥ 60% of your 1:1 messages | metadata | Emerald Flow; three spheres in close orbit |
| **The Comedian** | ≥ 8% of your sent messages contain laughter (😂 🤣 😆, "haha", "lol") or a "Haha" reaction | **text** | Solar Echo; bubbles bounce with `bouncy` springs |
| **The Double Texter** | ≥ 20% of your turns in 1:1 chats include a follow-up sent ≥ 2 minutes after your previous message, before any reply | metadata | Echo Aurora; bubbles arrive in pairs |

**Choosing one:** for each archetype that can be computed, *strength* = observed value ÷ threshold. The Minimalist's rule is a ceiling, so its strength is threshold ÷ observed. Archetypes with strength ≥ 1 are eligible, and the highest strength wins. Ties go to the order in the table. If none is eligible, Scene 11 is skipped. The scene always shows the winning rule and the user's value, so the label can be checked.

These are playful labels. **They are not psychological diagnoses or definitive personality assessments**, and the UI says so on the scene itself.

**Synthetic check** (ad-hoc SQL in Phase 1, since confirmed by Phase 2's tested metric functions for 2026; double-texting share 14.9%, below 20%):
- **The FaceTimer** clears its threshold with 155.3 hours of answered FaceTime (strength 1.49).
- **The Social Butterfly** clears it with 32 two-way contacts (strength 1.07).
- **The Night Owl** does not (14.0% of sent messages late at night), and neither does **The Loyalist** (top 3 contacts are 53.9% of 1:1 messages).
- **The Double Texter** does not qualify (14.9%). The text-based archetypes are not computed, because text analytics is off.
- In 2025 The FaceTimer also wins (strength 1.25).

So with these draft rules, the prototype shows The FaceTimer for both synthetic years.
