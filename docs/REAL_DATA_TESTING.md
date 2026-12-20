# Testing with real data safely (from Phase 3)

This document sets the rules for the first time AppleEcho touches real communication data, which may happen only after the owner's explicit, recorded authorization. It also governs how an AI coding assistant (Claude Code) takes part. Until then, all work uses the synthetic dataset.

## Roles

- **The owner** runs real-data commands on their own Mac and is the only person who sees real values: names, numbers, message text, exact per-person statistics.
- **The assistant** writes and reviews code, runs tests on synthetic data, and reads only **allowlisted diagnostics**. It never asks for real values to be pasted into the conversation.

## What may enter a development session

Only output built with `appleecho.diagnostics` (`diagnostic()`, `SafeReport`). Its fields are allowlisted:
- enum-like codes (event, source, status, permission, mode, capability, macOS and SQLite versions);
- schema identifiers (table and column names, which are Apple's or ours, never the user's);
- booleans;
- integers for schema version, year and duration;
- **counts as order-of-magnitude buckets** (`0`, `1-9`, `10-99`, …).

Any other field is an error, not something redacted afterwards. Exact counts appear only if `SafeReport(exact_counts_authorized=True)` is set from a recorded owner authorization.

Example of an acceptable probe line:
```
event=schema_inspected source=messages schema_version=… tables=message,handle,chat supported=true
event=rows_counted source=messages row_count_bucket=10000-99999
```

## Never

- Print raw rows, `SELECT *` output, names, phone numbers, email addresses, message text, attachment names, or per-person statistics to a terminal the assistant can read.
- Take screenshots or recordings while real data is on screen. Visual review uses synthetic data only.
- Copy Apple databases, snapshots or exports into the repository, `.review/`, the scratchpad or any synced folder.
- Send real values to web searches, issue trackers, connectors or AI tools.
- Commit anything from `data/`, `exports/`, `snapshots/`, `.run/` or `.review/`, or bypass the pre-commit hook.
- Search the filesystem broadly (`find /`, `grep -r ~`). Such a search can pass through protected Apple stores. Search only the repository, `.tools/` and named caches.

## Procedure for a real-data check

1. Confirm the authorization covers the source and the kind of access, and note it in DEVELOPMENT_LOG.md.
2. Run the probe as the owner. It snapshots via the backup API, inspects the schema and prints a `SafeReport`.
3. Share only the `SafeReport` lines with the assistant.
4. Validate metrics against synthetic planted storylines (logic) and the owner's own spot checks (real values, seen only by the owner).
5. Delete snapshots (automatic). Check `file_state()` shows the originals unchanged.

## Logs

The redacting log-record factory is installed for every logger:
- the session token is redacted by value;
- emails, phone numbers, `/Users/<name>` paths and Bearer credentials are redacted by pattern;
- exception messages are dropped, keeping only type and frames.

That is a last line of defence, **not** a licence to log values. Code should log codes, not data.
