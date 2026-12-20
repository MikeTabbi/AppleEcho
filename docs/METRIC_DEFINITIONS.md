# Metric definitions

Every number AppleEcho shows comes from a definition on this page and a function tested against it. **Status: draft.** The definitions are written against the normalized store (`backend/src/appleecho/store/schema.sql`). Phase 3 validates how Apple's data maps onto them, Phase 4 implements and tests the functions, and Phase 2 implements the subset the prototype needs on synthetic data.

If a metric cannot be computed exactly from the available data, it is **absent**. It is never estimated, padded or set to zero.

## Conventions

| Term | Definition |
|---|---|
| **Year** | A calendar year in local time: events whose local timestamp (`sent_local`, `started_local`) falls from 1 January 00:00:00 to 31 December 23:59:59. Calls count in the year they *start*. |
| **Local time** | The event's wall-clock time with its UTC offset, as stored. For Apple data, it is converted from UTC with the Mac's time-zone rules for the user's time zone. Limitation: events while travelling appear in home time. |
| **Day** | A local calendar date. Days are always counted on local dates, never as 24-hour blocks, so daylight-saving changes cannot split or merge days. |
| **Message** | A message the user sent or received in a 1:1 or group conversation, on iMessage, SMS or RCS, including attachment-only messages. **Excluded:** reactions (tapbacks), edits (the message counts once), unsent messages, system events (renames, joins, leaves), receipts. Phase 3 identifies how Apple marks each of these. |
| **Sent / received** | `is_from_me` = 1 / 0. |
| **Conversation** | *Direct*: exactly one other participant. *Group*: two or more others. |
| **Call** | A call record of kind `facetime_video`, `facetime_audio` or `phone`. *Answered* means connected. Duration exists only for answered calls; unanswered calls have 0 seconds. |
| **Person** | A contact (several handles merge into one person when Contacts links them), or an unmatched handle. Unmatched handles appear as "Unsaved number" and are never shown in full in exports. |
| **Text analytics** | Anything that reads message content (length, emoji, laughter). It is computed **only with the user's consent**. Without consent these metrics are absent and the scenes that need them are skipped. |

## Volume

| Id | Definition | Notes |
|---|---|---|
| `messages.total` | Messages in the year, sent plus received | Scene 2 |
| `messages.sent` / `messages.received` | Messages with `is_from_me` = 1 / 0 | Scene 3 |
| `messages.by_service` | Count per service (iMessage, SMS, RCS) | Scene 3 drill-down |
| `messages.by_month` | Twelve monthly counts | Trends, drill-downs |

## People

| Id | Definition | Notes |
|---|---|---|
| `contacts.top` | People ranked by messages exchanged in **direct** conversations (sent plus received) in the year. Ties: more answered call seconds, then lower internal id. Up to 5 are shown. | Scene 4 needs at least 3 people with two-way conversation |
| `contacts.two_way_count` | People with at least one message in each direction in direct conversations | The Social Butterfly |
| `contacts.top3_share` | Messages with the top 3 people ÷ all direct messages | The Loyalist |
| `contacts.detail[id]` | For one person: messages sent and received, calls answered and unanswered, FaceTime seconds, phone seconds, longest streak, busiest month | Drill-downs, contact recaps |

## Calls

| Id | Definition | Notes |
|---|---|---|
| `facetime.total_seconds` | Sum of `duration_seconds` of answered FaceTime calls (video plus audio) starting in the year | Scene 5 needs at least 1 answered call |
| `facetime.calls` | Count of answered FaceTime calls | Scene 5 |
| `facetime.unanswered` | Count of FaceTime calls not answered (incoming missed or outgoing unanswered) | Detail |
| `facetime.by_kind` | Seconds and counts, video and audio separately | Scene 5 toggle |
| `facetime.longest_call` | The answered FaceTime call with the greatest duration; ties: the earliest start. Reports duration, start, kind and person (the person is revealed only on request). | Scene 6 needs at least 60 minutes |
| `phone.calls` / `phone.total_seconds` / `phone.unanswered` / `phone.longest_call` | The same definitions for `kind = phone` | Dashboard |

## Groups

| Id | Definition | Notes |
|---|---|---|
| `groups.most_active` | The group conversation with the most messages in the year. Ties: more participants, then lower id. Reports the title ("Unnamed group" if none), message count, the user's sent count and share, and the participant count. | Scene 7 needs at least 100 messages |

## Consistency

| Id | Definition | Notes |
|---|---|---|
| `streak.longest` | For each person: the longest run of **consecutive local days** on each of which there was at least one direct message (either direction) or an answered call (any kind) with that person. The metric is the longest run over all people (ties: the run ending latest). Only days inside the year count. Reports person, length, start and end. | Scene 8 needs at least 7 days |

## Rhythm

| Id | Definition | Notes |
|---|---|---|
| `activity.by_hour` | 24 counts by local hour: messages (sent plus received) and calls started | Scene 9 needs at least 100 events |
| `activity.by_weekday` | 7 counts by local weekday | Scene 9 toggle |
| `activity.peak_hour` | The hour with the most events; ties: the earlier hour | Scene 9 lighting |
| `activity.night_share` | Sent messages with local time 22:00–04:59 ÷ all sent messages | The Night Owl |
| `messages.double_text_share` | In direct conversations, a *turn* is a maximal run of consecutive messages from the user. A turn *has a follow-up* if any message in it was sent at least 2 minutes after the previous one. Share = turns with a follow-up ÷ all turns. | The Double Texter |

## Expression (text analytics, consent required)

| Id | Definition | Notes |
|---|---|---|
| `emoji.top` | Emoji in sent messages, counted as extended grapheme clusters (skin-tone variants merged with their base), top 5 with counts | Scene 10 needs at least 20 emoji |
| `text.median_sent_length` | Median length, in grapheme clusters, of sent messages that contain text | The Storyteller, The Minimalist |
| `text.laughter_share` | Sent messages containing 😂 🤣 😆, "haha" or "lol" (whole word, case-insensitive), or a "Haha" reaction, ÷ sent messages | The Comedian |

## Identity

`archetype`: chosen by the deterministic rules in [WRAPPED_STORYBOARD.md](WRAPPED_STORYBOARD.md#communication-archetypes) from `activity.night_share`, `text.median_sent_length`, `facetime.total_seconds`, `contacts.two_way_count`, `contacts.top3_share`, `text.laughter_share` and `messages.double_text_share`. The scene shows the winning rule and its input value.

## Coverage

| Id | Definition |
|---|---|
| `coverage.first_event` / `coverage.last_event` | Earliest and latest event in the year |
| `coverage.days_with_events` | Local days in the year with at least one event |
| `coverage.longest_gap_days` | Longest run of days without events |
| `coverage.sources` | Which sources were available (messages, calls, contacts) and whether text analytics was enabled |

If the first event is after 31 January, the last is before 1 December, or a gap exceeds 30 days, Wrapped shows a coverage note on the opening and summary scenes. **Numbers describe what is on this Mac, not everything that ever happened.**

**Phase 2.5 additions** ([DATA_COVERAGE.md](DATA_COVERAGE.md)):
- `coverage.sources[]` reports, per category: status, reason, permission, completeness (`complete`, `partial` or `unknown`), observed earliest and latest record, record count, supported and unsupported metric groups, and known-missing facts.
- `coverage.unavailable` maps each metric group whose source is unusable to that source's status. **Those metrics are `null`, never 0**, and the scenes that need them are skipped with a stated reason.
- Completeness is separate from the observed range. Synthetic data is `complete`. Real data is `unknown` unless proven, and then the notice "Full-year coverage is unverified." appears.
- Contact privacy rules change the inputs: `exclude_all` removes a person's interactions from every aggregate (including totals and personality rules), and `exclude_individual` removes them from rankings, streaks and the longest call only ([CONTACT_PRIVACY.md](CONTACT_PRIVACY.md)).
- Text metrics (`expression.*`) need both Messages and current message-content consent. Without it they are `null` and the gallery's "Why it won" table shows "Needs text analytics".

## Comparisons

Plain-language comparisons ("about 6.5 days of nonstop calls") make big numbers feel real. Rules:
- Compute from the exact value, with a fixed reference unit: **a day of 24 hours**, **a 2-hour film**, **a 40-hour working week**.
- Choose the unit that gives a value between 1 and 100, and show it with "about", rounded to one decimal or a simple half.
- Never mix units, never exaggerate, and always show the exact value next to the comparison.
- `comparisons.year_over_year` (Phase 7): compares only metrics present in both years, and only when both years pass the coverage rule.

## Synthetic dataset

Generated by `make synth` (`appleecho.synthetic`, generator version 1). Every person, number and message is fictional. Phone numbers use the 555-0100 to 555-0199 range, and email addresses use `example.com`, `.org` and `.net`.

| Property | Value |
|---|---|
| Seed, years, time zone | 2026; 2025–2026; America/New_York |
| People, conversations | 32 contacts (41 handles: 32 phone, 9 email); 37 conversations (32 direct, 5 group) |
| Messages | 32,734 (2025: 14,925; 2026: 17,809); services: iMessage 31,460, SMS 958, RCS 316 |
| Calls | 1,821 (2025: 847; 2026: 974); 79 from unknown callers |
| Fingerprint (SHA-256 over the config and the canonical JSON of every record) | `7803b10fcc25c60a70e381bb19ded14742b81c9c6841f185186b6027000b532b` |
| File size | 3,649,536 bytes |

The same seed always produces the same fingerprint, which a test asserts. These values were measured on 2026-12-19 from the generated file.

### Planted storylines

Patterns placed on purpose, so scenes and metrics can be tested against known answers. They are recorded in `dataset_meta.synthetic_storylines`.

| Storyline | Planted | Scene | Asserted by a test |
|---|---|---|---|
| Longest streak | 214 consecutive days with contact #6, 2026-02-09 to 2026-09-10, with quiet days on either side | 8 | ✅ exact, and the longest |
| Marathon FaceTime | 17,232 s (4 h 47 min 12 s) outgoing video call with contact #19, Saturday 2026-07-18 at 21:12 local time | 6 | ✅ unique longest call |
| Chaos group | "Fantasy League" (#33), the dominant group (2,573 messages in 2026; the next group has 811) | 7 | ✅ busiest group |
| Night-owl contact | Contact #17's conversations skew late at night | 9 | ✅ writes late |
| Storytellers | Contacts #13 and #30 write long messages | 10, 11 | ◻︎ add when text metrics exist (Phase 2) |
| FaceTime contact | Contact #19, the most frequent FaceTime partner | 5 | Indirect (marathon) |

### Reference values for Phase 2

Measured with ad-hoc SQL in Phase 1, for the 2026 synthetic year. Phase 2's metric functions must reproduce these numbers or explain any difference in a test:

| Metric | Value |
|---|---|
| `messages.total` / `sent` / `received` | 17,809 / 7,952 / 9,857 |
| `facetime.calls` / `facetime.total_seconds` | 479 / 559,175 s (155.33 h) |
| `facetime.unanswered` | 125 |
| `facetime.longest_call` | 17,232 s |
| `groups.most_active` | Fantasy League: 2,573 messages, 523 sent by the user, 7 participants |
| `activity.night_share` | 14.0% |
| Direct messages; `contacts.top3_share`; `contacts.two_way_count` | 12,396; 53.9%; 32 |
