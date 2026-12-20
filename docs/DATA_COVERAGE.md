# Data coverage: what the records can and cannot support

A recap is only as honest as its records. AppleEcho keeps two ideas apart and shows both:

- **Observed coverage** is measured: the earliest and latest record, record counts, days with events, and the longest gap.
- **Completeness** is whether those records are *everything*. Synthetic data is `complete` by construction. Real data defaults to `unknown`, because a first and a last record do not prove that nothing between them is missing. Messages kept only in iCloud, history on another device, and deletions are all invisible to the Mac.

**Missing is never zero.** A metric whose source is unusable is `null` in the API and listed in `coverage.unavailable`. The UI says "Not available" or skips the scene. It never shows 0.

## The model (`backend/src/appleecho/metrics/coverage.py`)

Per category (`SourceCoverage`):
- status, reason, permission and completeness;
- `earliest_local`, `latest_local` and `record_count` (only for usable sources; message content is never counted, so its column is never touched without consent);
- `has_records_in_year`;
- `supported_metrics` / `unsupported_metrics`: the metric groups below;
- `known_missing`: facts AppleEcho knows it cannot see, whatever the state. These are reactions, edits and unsends (Messages), group FaceTime participants, contact photos, and attachment content.

**Metric groups and what they need:**

| Group | Needs |
|---|---|
| `messages.volume`, `messages.by_service`, `messages.double_text`, `activity.hourly`, `contacts.ranking`, `contacts.streaks` | Messages |
| `contacts.names` | Contacts |
| `facetime.duration`, `facetime.longest_call` | FaceTime |
| `phone.calls` | Phone |
| `text.length`, `text.laughter` | Messages **and** message content |

## Notices

`notices()` produces short, plain notices (`info` or `caution`):

| Code | When | Title |
|---|---|---|
| `year_in_progress` | The year has not ended | "This year is still in progress." (Synthetic: the data runs past today) |
| `completeness_unknown` | Completeness is not `complete` | "Full-year coverage is unverified." |
| `records_may_be_missing` | First record after 31 January, last before 1 December, or a gap over 30 days | "Some communication records may be unavailable." The detail gives the dates and the gap length |
| `<category>_unavailable` | Messages, FaceTime or phone is not usable | "FaceTime data is unavailable." The detail gives the reason, plus "Scenes that need it are skipped." |
| `contact_names_unavailable` | Messages usable, Contacts not | "People appear as anonymous labels instead of names." |

## In the UI

- **Opening scene:** one concise pill with the most important notice (`headlineNotice`), and an **"About this recap"** chip. The chip opens `CoverageDetails`, which shows:
  - whether the data is synthetic or from this Mac;
  - completeness;
  - every notice;
  - each source's status, observed range, record count and known gaps;
  - the scenes skipped and why (scenes the user hid are not listed as data problems);
  - the reminder that an observed range is not proof of completeness, and missing is not zero.
- **Scenes:** `definitions.ts` skips a scene with reason `source-unavailable` and a sentence ("FaceTime history is turned off in AppleEcho"). Partial data shows "Not available" for the missing part. For example, the Inner Circle drill-down says "Split not shown" or "FaceTime history is unavailable".
- **Overview and Settings:** source statuses use the same reason text (`features/settings/reasons.ts`).

## Tests

- Backend `test_coverage_and_scope.py` (16): groups follow usable sources, null not zero, the notice rules, known-missing lists, no content counting without consent.
- Frontend `wrapped/engine/coverage.test.ts` (10): scenes skip with reasons, headline selection, nulls render as "Not available", no zeros for missing sources.
- Synthetic preview: switch a source off in Settings to see the notices and skips on synthetic data (labelled as a simulation).
