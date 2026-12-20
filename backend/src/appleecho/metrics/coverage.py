"""Data coverage: what the records can and cannot support (docs/DATA_ACCESS.md, "Coverage").

Two ideas stay apart:

* **Observed coverage**: the earliest and latest records, record counts, days with events and
  gaps. This is measured.
* **Completeness**: whether those records are *everything*. Synthetic data is complete by
  construction. Real data is ``unknown``, because seeing a first and last record does not prove
  that nothing between them is missing (iCloud-only history, other devices, deletions).

A metric whose source is unusable is reported in ``unavailable`` and is ``null`` in the metrics,
never zero.
"""

import sqlite3
from datetime import date
from typing import Literal

from pydantic import BaseModel

from appleecho.providers import (
    USABLE_STATUSES,
    Completeness,
    DataCategory,
    DataMode,
    PermissionState,
    SourceStatus,
)

#: Metric groups each category supports. A group needs every category listed for it.
METRIC_GROUPS: dict[str, frozenset[DataCategory]] = {
    "messages.volume": frozenset({DataCategory.MESSAGES}),
    "messages.by_service": frozenset({DataCategory.MESSAGES}),
    "messages.double_text": frozenset({DataCategory.MESSAGES}),
    "activity.hourly": frozenset({DataCategory.MESSAGES}),
    "contacts.ranking": frozenset({DataCategory.MESSAGES}),
    "contacts.streaks": frozenset({DataCategory.MESSAGES}),
    "contacts.names": frozenset({DataCategory.CONTACTS}),
    "facetime.duration": frozenset({DataCategory.FACETIME}),
    "facetime.longest_call": frozenset({DataCategory.FACETIME}),
    "phone.calls": frozenset({DataCategory.PHONE}),
    "text.length": frozenset({DataCategory.MESSAGES, DataCategory.MESSAGE_CONTENT}),
    "text.laughter": frozenset({DataCategory.MESSAGES, DataCategory.MESSAGE_CONTENT}),
}

#: Facts AppleEcho knows it cannot see, whatever the source state (shown in the details).
KNOWN_MISSING: dict[DataCategory, list[str]] = {
    DataCategory.MESSAGES: ["reactions", "edits_and_unsends"],
    DataCategory.FACETIME: ["group_facetime_participants"],
    DataCategory.PHONE: [],
    DataCategory.CONTACTS: ["contact_photos"],
    DataCategory.MESSAGE_CONTENT: ["attachments_content"],
}


class SourceInput(BaseModel):
    """A source's resolved state, as the data service reports it."""

    category: DataCategory
    status: SourceStatus
    reason: str
    permission: PermissionState
    completeness: Completeness


class SourceCoverage(BaseModel):
    category: DataCategory
    status: SourceStatus
    reason: str
    permission: PermissionState
    completeness: Completeness
    earliest_local: str | None
    latest_local: str | None
    record_count: int | None
    has_records_in_year: bool | None
    supported_metrics: list[str]
    unsupported_metrics: list[str]
    known_missing: list[str]


class CoverageNotice(BaseModel):
    code: str
    severity: Literal["info", "caution"]
    title: str
    detail: str


def supported_groups(usable: frozenset[DataCategory]) -> tuple[list[str], list[str]]:
    supported = [g for g, needs in METRIC_GROUPS.items() if needs <= usable]
    return supported, [g for g in METRIC_GROUPS if g not in supported]


_RANGE_SQL: dict[DataCategory, str] = {
    DataCategory.MESSAGES: "SELECT MIN(sent_local), MAX(sent_local), COUNT(*) FROM messages",
    DataCategory.FACETIME: (
        "SELECT MIN(started_local), MAX(started_local), COUNT(*) FROM calls"
        " WHERE kind IN ('facetime_video', 'facetime_audio')"
    ),
    DataCategory.PHONE: (
        "SELECT MIN(started_local), MAX(started_local), COUNT(*) FROM calls WHERE kind = 'phone'"
    ),
    DataCategory.CONTACTS: "SELECT NULL, NULL, COUNT(*) FROM contacts",
}


def source_coverage(
    conn: sqlite3.Connection | None, sources: list[SourceInput], year: int
) -> list[SourceCoverage]:
    usable = frozenset(s.category for s in sources if s.status in USABLE_STATUSES)
    lo, hi = f"{year:04d}-01-01", f"{year + 1:04d}-01-01"
    out = []
    for source in sources:
        earliest = latest = None
        count: int | None = None
        in_year: bool | None = None
        sql = _RANGE_SQL.get(source.category)
        # Message content is never counted: with consent off, the body column is not touched.
        if conn is not None and source.category in usable and sql is not None:
            earliest, latest, count = conn.execute(sql).fetchone()
            if earliest is not None:
                in_year = earliest < hi and latest >= lo
        groups = [g for g, needs in METRIC_GROUPS.items() if source.category in needs]
        supported = [g for g in groups if METRIC_GROUPS[g] <= usable]
        out.append(
            SourceCoverage(
                category=source.category,
                status=source.status,
                reason=source.reason,
                permission=source.permission,
                completeness=source.completeness,
                earliest_local=earliest,
                latest_local=latest,
                record_count=count,
                has_records_in_year=in_year,
                supported_metrics=supported,
                unsupported_metrics=[g for g in groups if g not in supported],
                known_missing=KNOWN_MISSING[source.category],
            )
        )
    return out


#: Category → (title word, name at the start of a sentence, name mid-sentence).
_SOURCE_NAMES = {
    DataCategory.MESSAGES: ("Messages", "Messages", "Messages"),
    DataCategory.FACETIME: ("FaceTime", "FaceTime history", "FaceTime history"),
    DataCategory.PHONE: ("Phone call", "Phone-call history", "phone-call history"),
}

_STATUS_DETAIL = {
    SourceStatus.DISABLED: "{Name} is turned off in AppleEcho.",
    SourceStatus.PERMISSION_DENIED: "macOS has not allowed AppleEcho to read {name}.",
    SourceStatus.UNAVAILABLE: "No {name} was found on this Mac.",
    SourceStatus.UNSUPPORTED: "This Mac's {name} format is not supported yet.",
    SourceStatus.ERROR: "{Name} could not be read.",
    SourceStatus.NOT_IMPLEMENTED: "Reading {name} arrives in a later phase of AppleEcho.",
}


def _fmt(day: str) -> str:
    d = date.fromisoformat(day[:10])
    return f"{d.day} {d:%B}"


def notices(
    *,
    mode: DataMode,
    completeness: Completeness,
    sources: list[SourceInput],
    year_in_progress: bool,
    first_event_local: str | None,
    last_event_local: str | None,
    longest_gap_days: int | None,
    gap_note: bool,
) -> list[CoverageNotice]:
    out: list[CoverageNotice] = []
    if year_in_progress:
        detail = (
            "The synthetic data was generated for the whole year, so it runs past today."
            if mode is DataMode.SYNTHETIC
            else "The recap covers the year so far and will change as the year continues."
        )
        out.append(
            CoverageNotice(
                code="year_in_progress",
                severity="info",
                title="This year is still in progress.",
                detail=detail,
            )
        )
    if completeness is not Completeness.COMPLETE:
        out.append(
            CoverageNotice(
                code="completeness_unknown",
                severity="info",
                title="Full-year coverage is unverified.",
                detail=(
                    "This recap reflects locally available communication history. Messages kept "
                    "only in iCloud or on another device, and history deleted from this Mac, "
                    "cannot be counted."
                ),
            )
        )
    if gap_note and first_event_local and last_event_local:
        out.append(
            CoverageNotice(
                code="records_may_be_missing",
                severity="caution",
                title="Some communication records may be unavailable.",
                detail=(
                    f"The first record this year is on {_fmt(first_event_local)} and the last on "
                    f"{_fmt(last_event_local)}. The longest stretch without any record is "
                    f"{longest_gap_days} days."
                ),
            )
        )
    by_category = {s.category: s for s in sources}
    for category, (title_name, start_name, name) in _SOURCE_NAMES.items():
        source = by_category.get(category)
        if source is None or source.status in USABLE_STATUSES:
            continue
        template = _STATUS_DETAIL.get(source.status, "{Name} is unavailable.")
        out.append(
            CoverageNotice(
                code=f"{category}_unavailable",
                severity="caution",
                title=f"{title_name} data is unavailable.",
                detail=template.format(Name=start_name, name=name)
                + " Scenes that need it are skipped.",
            )
        )
    contacts = by_category.get(DataCategory.CONTACTS)
    messages = by_category.get(DataCategory.MESSAGES)
    if (
        contacts is not None
        and contacts.status not in USABLE_STATUSES
        and messages is not None
        and messages.status in USABLE_STATUSES
    ):
        out.append(
            CoverageNotice(
                code="contact_names_unavailable",
                severity="caution",
                title="Messages are available, but contact names are not.",
                detail="People appear as anonymous labels instead of names.",
            )
        )
    return out
