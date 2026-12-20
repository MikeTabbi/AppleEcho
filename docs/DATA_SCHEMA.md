# Data schema

There are three layers:
- AppleEcho's **normalized store** (one SQLite schema for every source);
- the **API payloads** the UI reads;
- the **persisted app state**.

None of them is one of Apple's formats. Apple schemas are discovered in Phase 3 ([PHASE_3_PLAN.md](PHASE_3_PLAN.md)).

## 1. Normalized store (`backend/src/appleecho/store/schema.sql`, version 1)

| Table | Columns (key ones) | Notes |
|---|---|---|
| `dataset_meta` | `key`, `value` | Provenance: `source` (`synthetic`, or a real label from Phase 4), generator, seed, fingerprint, years, timezone. Providers refuse a store whose `source` does not match their mode |
| `contacts` | `id`, `display_name` | People. `display_name` is subject to contact privacy rules in every payload |
| `handles` | `contact_id`, `kind` (`phone` \| `email`), `value` (unique) | Never sent to the UI |
| `conversations` | `kind` (`direct` \| `group`), `title` | |
| `conversation_participants` | `conversation_id`, `contact_id` | |
| `messages` | `conversation_id`, `is_from_me`, `sender_contact_id` (NULL exactly when from me), `sent_utc`, `sent_local`, `service` (`iMessage` \| `SMS` \| `RCS`), `body`, `has_attachment` | `body` holds synthetic text only. Real bodies are stored only with current message-content consent |
| `calls` | `contact_id` (NULL for unknown callers), `kind` (`facetime_video` \| `facetime_audio` \| `phone`), `direction`, `answered`, `started_utc`, `started_local`, `duration_seconds` (0 when unanswered) | |

Timestamps are stored twice: `*_utc` (epoch seconds) for ordering, and `*_local` (ISO 8601 with offset) for calendar maths such as days, hours and streaks.

## 2. API payloads

All routes need the session token except `/api/health` ([SECURITY.md](SECURITY.md)).

### `GET /api/wrapped/{year}`

```
{ year,
  provenance: { source, is_synthetic, mode, generation, fingerprint, timezone, years_available },
  coverage:   { first_event_local, last_event_local, days_in_year, days_with_events, longest_gap_days,
                text_analytics_enabled, note_required, year_in_progress, as_of_local_date,
                completeness, sources[SourceCoverage], unavailable{group: status}, notices[CoverageNotice] },
  metrics:    { messages | null, facetime | null, people | null, streak | null, activity | null,
                double_text_share | null, text | null, archetype } }
```

- A metric is `null` when its source is unusable. It is never 0 ([DATA_COVERAGE.md](DATA_COVERAGE.md)).
- People (`people.top[]`, `streak`, `facetime.longest_call`) carry `contact_id`, `display_name` and `visibility`, where `visibility` is one of `shown`, `name_unavailable`, `name_hidden`, `identity_hidden`, `excluded` or `unknown_caller`. A name is present only for `shown`. The id is withheld for `identity_hidden`, `excluded` and `unknown_caller`. Per-person details of an `identity_hidden` person are `null` except the message total ([CONTACT_PRIVACY.md](CONTACT_PRIVACY.md)).
- `ContactDetail` fields are `rank`, `messages_total`, `messages_sent`, `messages_received`, `share_of_direct`, `facetime_calls`, `facetime_seconds`, `phone_calls`, `phone_seconds`, `days_in_touch`, `longest_streak_days` and `busiest_month`. Each is nullable when its source is unusable.

The frontend fixtures `frontend/src/wrapped/test/wrapped-{2025,2026}.synthetic.json` and `personas.synthetic.json` are saved outputs of these functions on synthetic data. Drift tests keep them equal (`test_metrics_wrapped.py`, `test_personas.py`).

### `GET /api/data/status`

`{ mode, generation, records_available, blocked_reason, real_data_extraction_enabled, simulate_permissions, onboarding_completed, state_load_error, explanation_version, sources[SourceState], consent{category: {enabled, granted_utc, explanation_version}}, simulated_conditions | null, synthetic_preview{disabled[], text_analytics} }`

`SourceState` contains `category`, `status`, `reason`, `permission`, `completeness`, `consented` (true only for consent given to the current explanation), `provider` and `simulated`.

### Other routes

| Route | Body → Response |
|---|---|
| `GET /api/dataset` | Provenance and counts of the active store, or 409 / 503 |
| `GET /api/data/sources` | `SourceExplanation[]` |
| `PUT /api/data/mode` | `{mode}` → `DataStatus` |
| `PUT /api/data/consent/{category}` | `{enabled, acknowledged, explanation_version}` → `DataStatus`, or 409 |
| `POST /api/data/consent/revoke-all` | `{}` → `DataStatus` (synthetic mode) |
| `PUT /api/data/simulation/{category}` | `{condition}` → `DataStatus` |
| `PUT /api/data/synthetic-preview` | `{disabled[], text_analytics}` → `DataStatus` |
| `PUT /api/data/onboarding` | `{completed}` → `DataStatus` |
| `POST /api/data/clear` | `{scope: "generated"}` → `{cleared, status}` |
| `GET /api/privacy/contacts` | `{mode, contacts[{contact_id, display_name, rule}]}`: the settings list, which names people so the user can choose |
| `PUT /api/privacy/contacts/{id}` | `{rule}` (a rule or `"none"`) → `ContactPrivacy` |

Errors are always `{detail, code}` with fixed, safe text.

## 3. Persisted state (`data/state/state.json`, version 1)

`{ version, mode, consent{category: CategoryConsent}, onboarding_completed, simulated_conditions{category: condition}, synthetic_preview, contact_rules{mode: {contact_id: rule}} }`

Unknown fields are rejected, and an invalid file fails closed to the defaults ([DATA_ACCESS.md](DATA_ACCESS.md)).
