# Data access: providers, modes, source states and consent

This document describes how AppleEcho decides which communication records it may read. It covers the data-provider contract, synthetic and real modes, every source state, application consent, simulated macOS permissions, and revocation. Everything described here exists and is tested in Phase 2.5. **No Apple data is read.** The Apple providers are placeholders, and a phase gate keeps real mode empty until the owner authorizes Phase 3 ([PHASE_3_PLAN.md](PHASE_3_PLAN.md)).

Related: [SECURITY.md](SECURITY.md) (the API), [DATABASE_ACCESS.md](DATABASE_ACCESS.md) (SQLite safety), [DATA_COVERAGE.md](DATA_COVERAGE.md) (coverage and notices), [CONTACT_PRIVACY.md](CONTACT_PRIVACY.md).

## Overview

```
          PersistedState (mode, consent, simulated conditions, preview, contact rules)
                                       │
providers ──probe()──►  DataService.active()  ──► ActiveData { mode, sources[], usable,
  SyntheticDataProvider                 │                      provider | None, blocked_reason,
  AppleMessages (placeholder)           │                      generation, contact_rules }
  AppleCallHistory (placeholder)        ▼
  AppleContacts (placeholder)    analytics read ONLY provider.open_records() (read-only)
```

- **Analytics never know the mode.** Metrics receive a read-only connection to AppleEcho's normalized schema (`store/schema.sql`). The mode travels separately, as provenance, and the UI always shows it.
- **One decision point.** `DataService.active()` (`backend/src/appleecho/service.py`) is the only code that chooses a provider.

## Providers

| Provider | Mode | Categories | State in Phase 2.5 |
|---|---|---|---|
| `SyntheticDataProvider` | synthetic | all five | Working. It reads `data/synthetic/appleecho-synthetic.db` read-only, and refuses a store whose `dataset_meta.source` is not `synthetic` |
| `AppleMessagesDataProvider` | real | messages, message_content | Placeholder: probe returns `not_implemented`, `open_records()` raises |
| `AppleCallHistoryDataProvider` | real | facetime, phone | Placeholder |
| `AppleContactsDataProvider` | real | contacts | Placeholder (Phase 3 uses the Contacts framework, not database files) |

The contract (`providers/base.py`):
- `probe()` reports availability **without reading communication records**;
- `open_records()` yields a read-only connection, or raises a `ProviderError` with a fixed, safe message;
- `fingerprint()` identifies the records' content, for cache keys.

A provider never substitutes another provider's data.

**Two independent gates keep real mode empty in Phase 2.5:**
1. the Apple providers are not implemented and contain no paths (a test asserts the module names none);
2. `REAL_DATA_EXTRACTION_ENABLED = False` in `providers/apple.py`. The service refuses real records while it is false, even from a provider that claims to be implemented (tested with a fake implemented provider). Flipping it needs the owner's recorded authorization.

## Data modes

| Mode | Default | Records come from | When a source is missing |
|---|---|---|---|
| **Synthetic** | ✅ | The synthetic provider | Only if a developer turns it off in the synthetic preview (labelled "simulation") |
| **Real** ("Data from this Mac") | | The normalized store of imported real data (Phase 4), only for usable categories | Reported as missing. **Never filled with synthetic data** |

- Switching mode, changing consent, changing a simulated condition, or changing a contact rule creates a new **generation**. The backend empties its result cache. The frontend refetches, and discards any response that belongs to an earlier generation, so a synthetic result can never appear in real mode, or the other way round.
- A store that is not labelled with the provider's mode is refused (`DataModeMismatchError`), so imported real data can never be served as synthetic, or the reverse.
- The active mode is always visible: the `DataModeBadge` on the overview, Settings and Design Lab ("Synthetic data", "Data from this Mac", "Real mode · no data yet", "· simulation"), and the mode pill in the Wrapped player ("Synthetic" or "From this Mac").
- In Phase 2.5, real mode always reports `records_available: false` with `blocked_reason: phase_3_not_authorized` (or `no_usable_sources`). Data endpoints answer `409 real_data_unavailable`, and the UI says so plainly, offering "Return to synthetic".

## Source states

Each category has one status (`SourceStatus`) and a stable reason code that is safe to log and show.

| Status | Meaning | Usable by analytics |
|---|---|---|
| `available` | Records readable | ✅ |
| `partial` | Some records readable, some known missing | ✅ (with a notice) |
| `unavailable` | The source does not exist, or the OS has not been asked | |
| `unsupported` | No provider, or an unrecognized schema | |
| `permission_denied` | The OS refused access | |
| `disabled` | Not enabled in AppleEcho, consent outdated, or switched off in the preview | |
| `error` | The source could not be read | |
| `not_implemented` | A Phase 2.5 placeholder | |

Completeness is reported separately (`complete`, `partial` or `unknown`). Synthetic data is `complete` by construction. Real data defaults to `unknown`, because AppleEcho cannot prove nothing is missing ([DATA_COVERAGE.md](DATA_COVERAGE.md)).

**Resolution order in real mode,** per category (first match wins):

1. no provider: `unsupported / no_provider`
2. consent not given: `disabled / consent_not_given`
3. consent given to an older explanation version: `disabled / consent_outdated`
4. message content without current Messages consent: `disabled / requires_messages`
5. simulated permission denied: `permission_denied`
6. simulated permission not determined: `unavailable / permission_not_determined`
7. simulated `source_missing`: `unavailable`; simulated `source_error`: `error`
8. otherwise the provider's own probe (in Phase 2.5, always `not_implemented / phase_3_not_authorized`)

Reason codes and their UI text: `frontend/src/features/settings/reasons.ts`.

## Consent (application level)

Consent is AppleEcho's own record of what the user agreed to. **It is separate from macOS permissions.** Granting consent requests no permission. Withdrawing consent revokes no permission (System Settings → Privacy & Security does that). Holding an OS permission does not count as consent.

| Source | Default | macOS permission it will need (Phase 3, to be confirmed) |
|---|---|---|
| Messages metadata (iMessage, SMS, RCS) | Off | Full Disk Access for the reading process |
| FaceTime history | Off | Full Disk Access (call history) |
| Phone calls | Off | Full Disk Access (call history) |
| Contacts | Off | The Contacts permission, through the Contacts framework |
| Message-content analytics (optional) | **Off** | Same as Messages. It also needs Messages consent first |

**Full Disk Access is broad but is not authority.** macOS grants it to an application as a whole, and it would technically let AppleEcho read much more than it needs. AppleEcho treats it as a technical capability only. What AppleEcho reads is limited by the user's per-source consent, the protected-path guard and allowlisted readers, and every source explanation says so.

**Rules,** enforced by the API (`api/data.py`):
- Enabling requires `acknowledged: true` and the current `explanation_version`. Otherwise `409 explanation_not_acknowledged`. The UI gets there only through the full explanation and a confirmation checkbox.
- When an explanation changes materially, `EXPLANATION_VERSION` is bumped. Consent recorded against an older version (or none) stops counting (`consent_outdated`), and the card shows "Review needed" until the user confirms again.
- Message content needs current Messages consent (`409 requires_messages`). Turning Messages off also withdraws content consent.
- Turning a source off is one step and takes effect immediately: a new generation, and the cache is cleared.
- **Withdraw all consent** turns every source off **and returns to synthetic mode**.
- **Clear generated data** deletes cached results now, and imported stores from Phase 4. It never touches Apple's databases, the synthetic dataset or saved choices.

Each source has an explanation (`consent/explanations.py`, shown by `SourceExplanationView`). It covers:
- what AppleEcho would read, and why;
- the features that depend on it;
- the macOS permission, and that it is broad but not authority;
- whether message text is needed;
- how data is processed (on this Mac only) and what is stored;
- how to turn it off, and how to delete derived data.

## Simulated macOS permissions

Phase 2.5 requests **no** macOS permission and checks nothing on the Mac. In Settings → "Simulated macOS conditions", a developer can set each source to:
- not asked yet;
- granted;
- denied;
- database missing;
- database error.

The UI then shows the matching state. Every simulated state is labelled "(simulated)". `Settings.simulate_permissions` is `True` and has no production path yet. Phase 3 replaces it with real permission checks.

The **synthetic preview** lets a developer switch synthetic categories off, to see how Wrapped handles a missing source. While it is active, the badge adds "· simulation".

## Onboarding (simulated)

`#/onboarding` has five steps:
1. Welcome.
2. Two kinds of permission (AppleEcho consent and macOS permissions).
3. Choose sources (consent, through the same API rules).
4. macOS (simulated): granted or denied, only for the chosen sources.
5. Done.

It stays in synthetic mode throughout. Focus moves to each step's heading. It can be restarted from Settings.

## Where state lives

`data/state/state.json` (git-ignored; `APPLEECHO_STATE_DIR` overrides the folder). The folder is mode 0700 and the file 0600, written atomically. An unreadable or invalid file **fails closed**: synthetic mode, nothing consented. Contact rules are stored per mode, so a rule made for a synthetic person never applies to a real one.

## Tests

- `test_providers.py` (21): the phase gate is closed; placeholders touch nothing and name no Apple paths; mode separation; no fallback to synthetic; the gate holds even for an implemented provider; simulated conditions; content needs Messages; outdated consent; generations and cache; per-mode contact rules; state persistence fails closed.
- `test_data_api.py`: consent rules over HTTP (409s), revoke-all, mode switch, clear, onboarding, simulation.
- Frontend: `Settings.test.tsx` (9), `Onboarding.test.tsx`, `DataModeBadge.test.tsx`, `WrappedRoute.test.tsx` (blocked real mode, generation keying).
