# Phase 3 plan: Apple data extraction (not started, needs authorization)

**Status:** plan only. Nothing here is implemented, and no Apple data has been read, listed or opened. Phase 3 starts only when the owner approves it **and** explicitly authorizes access, naming the sources and the scope. That authorization is recorded with its date in DEVELOPMENT_LOG.md and in the authorization table in PRIVACY.md.

Every statement below about macOS behaviour (permissions, schemas, file locations) is an **expectation to verify**, not a tested fact.

## What Phase 2.5 already provides

| Need | Ready in Phase 2.5 |
|---|---|
| Where readers plug in | `AppleMessagesDataProvider`, `AppleCallHistoryDataProvider`, `AppleContactsDataProvider` placeholders ([DATA_ACCESS.md](DATA_ACCESS.md)) |
| A gate that holds until authorized | `REAL_DATA_EXTRACTION_ENABLED = False`, enforced by the data service and asserted by a test |
| Safe SQLite reading | `dbaccess`: three write locks, WAL-aware reads, backup-API snapshots, schema profiles, structured errors ([DATABASE_ACCESS.md](DATABASE_ACCESS.md)) |
| Consent and states | Per-source consent with versioned explanations, simulated permission states, coverage notices |
| API protection | Per-launch token, origin and host checks ([SECURITY.md](SECURITY.md)) |
| Safe diagnostics | Allowlisted, bucketed diagnostics, and redacted logs ([REAL_DATA_TESTING.md](REAL_DATA_TESTING.md)) |

## Proposed order (each step needs the authorization to cover it)

### 1. Permission probing (no record access)
- Detect whether the backend process can open the Messages folder (the expected Full Disk Access signal) **without reading any record**: a refused open is the answer. Whether even this needs authorization is the owner's call; the plan assumes it does.
- Contacts: request the permission through the Contacts framework (`CNContactStore.requestAccess`). That needs a native helper or the Phase 8 shell, because the Python backend cannot present the prompt. Until then, Contacts stays "unsupported" and people appear anonymously.
- Replace the simulated conditions with real ones. The `permission_denied` and `unavailable` UI already exists.

### 2. Messages metadata (`~/Library/Messages/chat.db`, plus `-wal` and `-shm`)
- Snapshot through the one exempted snapshot step (see DATABASE_ACCESS.md, "Authorized paths in Phase 3"). Check that the originals are unchanged with `file_state()` before and after.
- Schema discovery through `inspect_schema()`, recorded as table and column names only, against the macOS version. Write a `SchemaProfile` for the validated versions.
- Expected tables to confirm: `message`, `handle`, `chat`, `chat_message_join`, `chat_handle_join`. Expected fields to confirm: the date epoch (2001-01-01, units seconds or nanoseconds), `is_from_me`, `service` (iMessage, SMS, RCS), `associated_message_type` (reactions, to exclude from counts), `cache_has_attachments`.
- **Never** select `text` or `attributedBody` unless message-content consent is current. The importer's SQL must not name those columns otherwise, and a test asserts that.

### 3. Call history (`~/Library/Application Support/CallHistoryDB/CallHistory.storedata`)
- A Core Data SQLite store. Snapshot and inspect the same way.
- Expected: `ZCALLRECORD` with date, duration, an answered/originated flag and a call type distinguishing phone, FaceTime video and FaceTime audio. To confirm.

### 4. Contacts (framework, not files)
- Map phone numbers and email addresses to names through the Contacts framework. No AddressBook database file is read.
- Normalize handles (E.164 numbers, lower-case emails) to match `handles`.

### 5. Coverage on real data
- First and last records, gaps, the effect of Messages in iCloud, and history on other devices. Completeness stays `unknown` unless it can be proven.

## First milestone metrics (proposed)

Chosen because they need only metadata and are easy to validate against the Messages app by eye:
1. Messages sent, received and exchanged per year.
2. Top people by messages exchanged (needs Contacts for names; anonymous otherwise).
3. Busiest hour and day.
4. FaceTime total duration and call count.
5. Phone calls: count and duration.
6. Coverage: observed range, gaps, completeness.

Validation: compare against the synthetic planted storylines for logic, and against the owner's own spot checks for real data. **Only the owner looks at real values.** The assistant sees bucketed diagnostics only (REAL_DATA_TESTING.md).

## Exit criteria

- Validated readers for the authorized sources, with `SchemaProfile`s for the macOS version in use.
- Test fixtures that mirror the real schemas, filled with **synthetic** values.
- Originals verified unchanged. Snapshots deleted after import.
- No private value printed to the terminal, logged, committed or sent anywhere.
