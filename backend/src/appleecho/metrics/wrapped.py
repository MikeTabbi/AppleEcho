"""Metrics for AppleEcho Wrapped, computed from the normalized store for one calendar year.

Definitions: docs/METRIC_DEFINITIONS.md. Each function takes a read-only connection and exact
filters and returns exact values. A metric that cannot be computed, because its source is
unavailable or its data is missing, is ``None``, never zero or a guess, and the reason is listed
in ``coverage.unavailable``.

Local calendar maths uses the stored local timestamps:
day = substr(x, 1, 10), hour = substr(x, 12, 2).

``AnalysisScope`` carries what the data service decided: which categories are usable, the
contact privacy rules, completeness, and "today" for the year-in-progress check. Metrics never
learn which provider supplied the records.
"""

import json
import sqlite3
from collections import defaultdict
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import date, timedelta
from itertools import pairwise
from typing import Literal

from pydantic import BaseModel

from appleecho.metrics.archetypes import ArchetypeResult, choose_archetype
from appleecho.metrics.comparisons import Comparison, duration_comparison
from appleecho.metrics.coverage import (
    METRIC_GROUPS,
    CoverageNotice,
    SourceCoverage,
    SourceInput,
    notices,
    source_coverage,
)
from appleecho.metrics.text import TextMetrics, text_metrics
from appleecho.providers import (
    USABLE_STATUSES,
    Completeness,
    DataCategory,
    DataMode,
    PermissionState,
    SourceStatus,
)

#: Sent messages between 22:00 and 04:59 local time count as late night.
NIGHT_HOURS = frozenset({22, 23, 0, 1, 2, 3, 4})
#: A follow-up is a message sent at least this long after the previous one in the same turn.
DOUBLE_TEXT_GAP_SECONDS = 120
FACETIME_KINDS = ("facetime_video", "facetime_audio")

ContactRuleName = Literal["hide_name", "hide_identity", "exclude_individual", "exclude_all"]
Visibility = Literal[
    "shown", "name_unavailable", "name_hidden", "identity_hidden", "excluded", "unknown_caller"
]


class YearNotFoundError(LookupError):
    """The store has no events in the requested year."""


@dataclass(frozen=True, slots=True)
class AnalysisScope:
    """What analytics may use. The default is every metadata category of a complete dataset."""

    categories: frozenset[DataCategory] = frozenset(DataCategory) - {DataCategory.MESSAGE_CONTENT}
    rules: Mapping[int, ContactRuleName] = field(default_factory=dict)
    completeness: Completeness = Completeness.COMPLETE
    mode: DataMode = DataMode.SYNTHETIC
    generation: str | None = None
    #: Each category's state for coverage reporting; derived from ``categories`` when omitted.
    sources: tuple[SourceInput, ...] | None = None
    #: "Today" in the dataset's time zone. ``None`` skips the year-in-progress check.
    today: date | None = None

    @property
    def text_enabled(self) -> bool:
        return {DataCategory.MESSAGES, DataCategory.MESSAGE_CONTENT} <= self.categories

    def source_inputs(self) -> list[SourceInput]:
        if self.sources is not None:
            return list(self.sources)
        return [
            SourceInput(
                category=c,
                status=SourceStatus.AVAILABLE if c in self.categories else SourceStatus.DISABLED,
                reason="scope",
                permission=PermissionState.NOT_REQUIRED,
                completeness=self.completeness,
            )
            for c in DataCategory
        ]


# ── Models (the JSON contract; mirrored in frontend/src/wrapped/engine/types.ts) ─────────────


class Provenance(BaseModel):
    source: Literal["synthetic", "apple-local"]
    is_synthetic: bool
    mode: DataMode
    generation: str | None
    fingerprint: str | None
    timezone: str
    years_available: list[int]


class Coverage(BaseModel):
    first_event_local: str
    last_event_local: str
    days_in_year: int
    days_with_events: int
    longest_gap_days: int
    text_analytics_enabled: bool
    note_required: bool  # first event after 31 Jan, last before 1 Dec, or a gap over 30 days
    year_in_progress: bool
    as_of_local_date: str | None
    completeness: Completeness
    sources: list[SourceCoverage]
    unavailable: dict[str, str]  # metric group → the status of the source it needs
    notices: list[CoverageNotice]


class MessageVolume(BaseModel):
    total: int
    sent: int
    received: int
    by_service: dict[str, int]


class LongestCall(BaseModel):
    call_id: int
    duration_seconds: int
    started_local: str
    kind: Literal["facetime_video", "facetime_audio"]
    direction: Literal["incoming", "outgoing"]
    contact_id: int | None  # None for an unknown caller, a hidden identity or an excluded person
    contact_name: str | None
    contact_visibility: Visibility


class KindTotals(BaseModel):
    calls: int
    seconds: int


class FaceTimeSummary(BaseModel):
    calls: int  # answered
    total_seconds: int
    unanswered: int
    by_kind: dict[str, KindTotals]
    longest_call: LongestCall
    comparison: Comparison | None


class ContactDetail(BaseModel):
    """One ranked person. Fields a privacy rule or a missing source withholds are ``None``."""

    contact_id: int | None  # None when the identity is hidden: nothing links scenes together
    rank: int
    display_name: str | None
    visibility: Visibility
    messages_total: int
    messages_sent: int | None
    messages_received: int | None
    share_of_direct: float | None  # of all direct messages in the year
    facetime_calls: int | None  # answered; None without FaceTime data
    facetime_seconds: int | None
    phone_calls: int | None  # answered; None without phone data
    phone_seconds: int | None
    days_in_touch: int | None  # local days with a direct message or an answered call
    longest_streak_days: int | None
    busiest_month: int | None  # 1-12; ties: the earlier month


class Streak(BaseModel):
    contact_id: int | None
    display_name: str | None
    visibility: Visibility
    days: int
    start: str | None  # withheld for a hidden identity
    end: str | None


class Activity(BaseModel):
    messages_by_hour: list[int]  # 24 local hours
    calls_by_hour: list[int] | None  # None when no call source is usable
    by_hour: list[int]  # messages plus calls started (calls only when usable)
    peak_hour: int  # ties: the earlier hour
    night_share: float  # sent messages 22:00-04:59 / all sent


class People(BaseModel):
    direct_messages: int
    two_way_count: int
    top3_share: float
    top: list[ContactDetail]


class WrappedMetrics(BaseModel):
    messages: MessageVolume | None  # None without Messages
    facetime: FaceTimeSummary | None  # None without FaceTime data or an answered call
    people: People | None
    streak: Streak | None
    activity: Activity | None
    double_text_share: float | None
    text: TextMetrics | None  # only with message-content analytics on
    archetype: ArchetypeResult


class WrappedInput(BaseModel):
    year: int
    provenance: Provenance
    coverage: Coverage
    metrics: WrappedMetrics


# ── Filters ──────────────────────────────────────────────────────────────────────────────────


def _year_bounds(year: int) -> tuple[str, str]:
    """Half-open range over ISO local timestamps: [year-01-01, (year+1)-01-01)."""
    return f"{year:04d}-01-01", f"{year + 1:04d}-01-01"


def _marks(values: list[int] | tuple[str, ...]) -> str:
    return ", ".join("?" * len(values))


@dataclass(frozen=True, slots=True)
class _Filter:
    """SQL fragments (fixed text, values bound as parameters) for one year and one scope."""

    lo: str
    hi: str
    excluded: tuple[int, ...]  # contacts excluded from all statistics
    excluded_direct: tuple[int, ...]  # their one-to-one conversations
    kinds: tuple[str, ...]  # usable call kinds
    facetime: bool
    phone: bool

    @classmethod
    def build(cls, conn: sqlite3.Connection, year: int, scope: AnalysisScope) -> _Filter:
        lo, hi = _year_bounds(year)
        excluded = tuple(sorted(cid for cid, rule in scope.rules.items() if rule == "exclude_all"))
        direct: tuple[int, ...] = ()
        if excluded:
            direct = tuple(
                row[0]
                for row in conn.execute(
                    "SELECT c.id FROM conversations c JOIN conversation_participants p"  # noqa: S608
                    " ON p.conversation_id = c.id WHERE c.kind = 'direct'"
                    f" AND p.contact_id IN ({_marks(list(excluded))})",
                    excluded,
                )
            )
        facetime = DataCategory.FACETIME in scope.categories
        phone = DataCategory.PHONE in scope.categories
        kinds = (*(FACETIME_KINDS if facetime else ()), *(("phone",) if phone else ()))
        return cls(lo, hi, excluded, direct, kinds, facetime, phone)

    def messages(self, alias: str = "") -> tuple[str, list[object]]:
        """WHERE clause for messages in the year, minus excluded people."""
        a = f"{alias}." if alias else ""
        sql = f"{a}sent_local >= ? AND {a}sent_local < ?"
        params: list[object] = [self.lo, self.hi]
        if self.excluded_direct:
            sql += f" AND {a}conversation_id NOT IN ({_marks(list(self.excluded_direct))})"
            params += self.excluded_direct
        if self.excluded:
            sql += (
                f" AND ({a}sender_contact_id IS NULL"
                f" OR {a}sender_contact_id NOT IN ({_marks(list(self.excluded))}))"
            )
            params += self.excluded
        return sql, params

    def calls(self) -> tuple[str, list[object]] | None:
        """WHERE clause for usable calls in the year, minus excluded people; None if none."""
        if not self.kinds:
            return None
        sql = f"started_local >= ? AND started_local < ? AND kind IN ({_marks(self.kinds)})"
        params: list[object] = [self.lo, self.hi, *self.kinds]
        if self.excluded:
            sql += f" AND (contact_id IS NULL OR contact_id NOT IN ({_marks(list(self.excluded))}))"
            params += self.excluded
        return sql, params


# ── Helpers ──────────────────────────────────────────────────────────────────────────────────


def _days_in_year(year: int) -> int:
    return (date(year + 1, 1, 1) - date(year, 1, 1)).days


def _longest_run(days: set[date]) -> tuple[int, date, date] | None:
    """Longest run of consecutive dates; ties: the run ending latest."""
    if not days:
        return None
    best: tuple[int, date, date] | None = None
    ordered = sorted(days)
    start = prev = ordered[0]
    for day in [*ordered[1:], None]:
        if day is not None and day == prev + timedelta(days=1):
            prev = day
            continue
        length = (prev - start).days + 1
        if best is None or length >= best[0]:  # ">=" so a later run wins a tie
            best = (length, start, prev)
        if day is not None:
            start = prev = day
    return best


def _names(conn: sqlite3.Connection) -> dict[int, str]:
    return dict(conn.execute("SELECT id, display_name FROM contacts").fetchall())


def _visibility(
    cid: int | None, rules: Mapping[int, ContactRuleName], names_usable: bool
) -> Visibility:
    if cid is None:
        return "unknown_caller"
    rule = rules.get(cid)
    if rule in ("exclude_individual", "exclude_all"):
        return "excluded"
    if rule == "hide_identity":
        return "identity_hidden"
    if rule == "hide_name":
        return "name_hidden"
    return "shown" if names_usable else "name_unavailable"


# ── Metric functions ─────────────────────────────────────────────────────────────────────────


def message_volume(conn: sqlite3.Connection, f: _Filter) -> MessageVolume:
    where, params = f.messages()
    row = conn.execute(
        f"SELECT COUNT(*), COALESCE(SUM(is_from_me), 0) FROM messages WHERE {where}",  # noqa: S608
        params,
    ).fetchone()
    services = conn.execute(
        f"SELECT service, COUNT(*) FROM messages WHERE {where} GROUP BY service ORDER BY service",  # noqa: S608
        params,
    ).fetchall()
    total, sent = int(row[0]), int(row[1])
    return MessageVolume(
        total=total,
        sent=sent,
        received=total - sent,
        by_service={str(s): int(n) for s, n in services},
    )


def facetime_summary(
    conn: sqlite3.Connection, f: _Filter, scope: AnalysisScope, names: dict[int, str]
) -> FaceTimeSummary | None:
    clause = f.calls()
    if not f.facetime or clause is None:
        return None
    where, params = clause
    rows = conn.execute(
        "SELECT id, kind, direction, answered, started_local, duration_seconds, contact_id"  # noqa: S608
        f" FROM calls WHERE {where} AND kind IN (?, ?) ORDER BY started_utc, id",
        [*params, *FACETIME_KINDS],
    ).fetchall()
    answered = [r for r in rows if r["answered"]]
    if not answered:
        return None
    by_kind = {
        kind: KindTotals(
            calls=sum(1 for r in answered if r["kind"] == kind),
            seconds=sum(r["duration_seconds"] for r in answered if r["kind"] == kind),
        )
        for kind in FACETIME_KINDS
    }
    # Greatest duration; rows are in start order, so max() keeps the earliest on a tie.
    longest = max(answered, key=lambda r: r["duration_seconds"])
    total = sum(r["duration_seconds"] for r in answered)
    cid = longest["contact_id"]
    visibility = _visibility(cid, scope.rules, DataCategory.CONTACTS in scope.categories)
    return FaceTimeSummary(
        calls=len(answered),
        total_seconds=total,
        unanswered=len(rows) - len(answered),
        by_kind=by_kind,
        longest_call=LongestCall(
            call_id=longest["id"],
            duration_seconds=longest["duration_seconds"],
            started_local=longest["started_local"],
            kind=longest["kind"],
            direction=longest["direction"],
            contact_id=cid if visibility in ("shown", "name_hidden", "name_unavailable") else None,
            contact_name=names.get(cid) if visibility == "shown" and cid is not None else None,
            contact_visibility=visibility,
        ),
        comparison=duration_comparison(total),
    )


def _direct_messages(conn: sqlite3.Connection, f: _Filter) -> list[sqlite3.Row]:
    """Direct-conversation messages in the year, with the other person's contact id."""
    where, params = f.messages("m")
    return conn.execute(
        f"""
        SELECT m.conversation_id, p.contact_id, m.is_from_me, m.sent_utc, m.sent_local, m.id
        FROM messages m
        JOIN conversations c ON c.id = m.conversation_id AND c.kind = 'direct'
        JOIN conversation_participants p ON p.conversation_id = m.conversation_id
        WHERE {where}
        ORDER BY m.conversation_id, m.sent_utc, m.id
        """,  # noqa: S608 - fixed fragments, bound values
        params,
    ).fetchall()


def _answered_calls(conn: sqlite3.Connection, f: _Filter) -> list[sqlite3.Row]:
    clause = f.calls()
    if clause is None:
        return []
    where, params = clause
    return conn.execute(
        "SELECT contact_id, kind, started_local, duration_seconds FROM calls"  # noqa: S608
        f" WHERE answered = 1 AND contact_id IS NOT NULL AND {where}",
        params,
    ).fetchall()


def _contact_days(direct: list[sqlite3.Row], calls: list[sqlite3.Row]) -> dict[int, set[date]]:
    """Local days with a direct message or an answered call, per person."""
    days: dict[int, set[date]] = defaultdict(set)
    for row in direct:
        days[row["contact_id"]].add(date.fromisoformat(row["sent_local"][:10]))
    for row in calls:
        days[row["contact_id"]].add(date.fromisoformat(row["started_local"][:10]))
    return days


def people(
    names: dict[int, str],
    direct: list[sqlite3.Row],
    calls: list[sqlite3.Row],
    contact_days: dict[int, set[date]],
    scope: AnalysisScope,
    f: _Filter,
    limit: int = 5,
) -> People:
    sent: dict[int, int] = defaultdict(int)
    received: dict[int, int] = defaultdict(int)
    months: dict[int, dict[int, int]] = defaultdict(lambda: defaultdict(int))
    for row in direct:
        cid = row["contact_id"]
        if row["is_from_me"]:
            sent[cid] += 1
        else:
            received[cid] += 1
        months[cid][int(row["sent_local"][5:7])] += 1

    call_totals: dict[int, dict[str, list[int]]] = defaultdict(
        lambda: {"facetime": [0, 0], "phone": [0, 0]}
    )
    for row in calls:
        bucket = "phone" if row["kind"] == "phone" else "facetime"
        call_totals[row["contact_id"]][bucket][0] += 1
        call_totals[row["contact_id"]][bucket][1] += row["duration_seconds"]

    contacts = set(sent) | set(received)
    total_direct = len(direct)

    def answered_seconds(cid: int) -> int:
        t = call_totals[cid]
        return t["facetime"][1] + t["phone"][1]

    ranking = sorted(
        contacts,
        key=lambda cid: (-(sent[cid] + received[cid]), -answered_seconds(cid), cid),
    )
    # Aggregates count everyone who is not excluded from all statistics (already filtered out).
    top3 = sum(sent[c] + received[c] for c in ranking[:3])
    names_usable = DataCategory.CONTACTS in scope.categories
    individuals = [c for c in ranking if scope.rules.get(c) != "exclude_individual"]

    top: list[ContactDetail] = []
    for rank, cid in enumerate(individuals[:limit], start=1):
        visibility = _visibility(cid, scope.rules, names_usable)
        total = sent[cid] + received[cid]
        if visibility == "identity_hidden":
            top.append(
                ContactDetail(
                    contact_id=None, rank=rank, display_name=None, visibility=visibility,
                    messages_total=total, messages_sent=None, messages_received=None,
                    share_of_direct=None, facetime_calls=None, facetime_seconds=None,
                    phone_calls=None, phone_seconds=None, days_in_touch=None,
                    longest_streak_days=None, busiest_month=None,
                )
            )  # fmt: skip
            continue
        run = _longest_run(contact_days[cid])
        month_counts = months[cid]
        busiest = min(month_counts, key=lambda m: (-month_counts[m], m))
        top.append(
            ContactDetail(
                contact_id=cid,
                rank=rank,
                display_name=names[cid] if visibility == "shown" else None,
                visibility=visibility,
                messages_total=total,
                messages_sent=sent[cid],
                messages_received=received[cid],
                share_of_direct=total / total_direct,
                facetime_calls=call_totals[cid]["facetime"][0] if f.facetime else None,
                facetime_seconds=call_totals[cid]["facetime"][1] if f.facetime else None,
                phone_calls=call_totals[cid]["phone"][0] if f.phone else None,
                phone_seconds=call_totals[cid]["phone"][1] if f.phone else None,
                days_in_touch=len(contact_days[cid]),
                longest_streak_days=run[0] if run else 0,
                busiest_month=busiest,
            )
        )

    return People(
        direct_messages=total_direct,
        two_way_count=sum(1 for c in contacts if sent[c] > 0 and received[c] > 0),
        top3_share=top3 / total_direct if total_direct else 0.0,
        top=top,
    )


def longest_streak(
    names: dict[int, str], contact_days: dict[int, set[date]], scope: AnalysisScope
) -> Streak | None:
    """Longest run of consecutive days in touch with one person; ties: the run ending latest."""
    best: tuple[int, date, date, int] | None = None
    for cid in sorted(contact_days):
        if scope.rules.get(cid) == "exclude_individual":
            continue
        run = _longest_run(contact_days[cid])
        if run is None:
            continue
        if best is None or (run[0], run[2]) > (best[0], best[2]):
            best = (*run, cid)
    if best is None:
        return None
    days, start, end, cid = best
    visibility = _visibility(cid, scope.rules, DataCategory.CONTACTS in scope.categories)
    if visibility == "identity_hidden":
        return Streak(
            contact_id=None, display_name=None, visibility=visibility, days=days, start=None,
            end=None,
        )  # fmt: skip
    return Streak(
        contact_id=cid,
        display_name=names[cid] if visibility == "shown" else None,
        visibility=visibility,
        days=days,
        start=start.isoformat(),
        end=end.isoformat(),
    )


def activity(conn: sqlite3.Connection, f: _Filter) -> Activity:
    messages = [0] * 24
    call_clause = f.calls()
    calls: list[int] | None = [0] * 24 if call_clause else None
    sent_total = sent_night = 0
    where, params = f.messages()
    for hour, is_from_me, n in conn.execute(
        "SELECT CAST(substr(sent_local, 12, 2) AS INTEGER), is_from_me, COUNT(*) FROM messages"  # noqa: S608
        f" WHERE {where} GROUP BY 1, 2",
        params,
    ):
        messages[hour] += n
        if is_from_me:
            sent_total += n
            if hour in NIGHT_HOURS:
                sent_night += n
    if calls is not None and call_clause is not None:
        call_where, call_params = call_clause
        for hour, n in conn.execute(
            "SELECT CAST(substr(started_local, 12, 2) AS INTEGER), COUNT(*) FROM calls"  # noqa: S608
            f" WHERE {call_where} GROUP BY 1",
            call_params,
        ):
            calls[hour] += n
    by_hour = [m + c for m, c in zip(messages, calls or [0] * 24, strict=True)]
    peak = max(range(24), key=lambda h: (by_hour[h], -h))
    return Activity(
        messages_by_hour=messages,
        calls_by_hour=calls,
        by_hour=by_hour,
        peak_hour=peak,
        night_share=sent_night / sent_total if sent_total else 0.0,
    )


def double_text_share(direct: list[sqlite3.Row]) -> float | None:
    """Share of the user's turns in direct chats that include a follow-up (gap ≥ 2 minutes).

    A turn is a maximal run of consecutive messages from the user within one conversation.
    ``direct`` must be ordered by conversation, then time.
    """
    turns = with_follow_up = 0
    in_turn = False
    has_follow_up = False
    prev_conv: int | None = None
    prev_utc = 0
    for row in [*direct, None]:
        new_conv = row is None or row["conversation_id"] != prev_conv
        mine = row is not None and bool(row["is_from_me"])
        if in_turn and (new_conv or not mine):  # the turn ends
            turns += 1
            with_follow_up += has_follow_up
            in_turn = False
        if row is None:
            break
        if mine:
            if in_turn:
                gap = row["sent_utc"] - prev_utc
                has_follow_up = has_follow_up or gap >= DOUBLE_TEXT_GAP_SECONDS
            else:
                in_turn, has_follow_up = True, False
        prev_conv, prev_utc = row["conversation_id"], row["sent_utc"]
    return with_follow_up / turns if turns else None


def _event_days(conn: sqlite3.Connection, year: int, scope: AnalysisScope) -> list[str]:
    """Local event timestamps' days in the year, over usable categories (not privacy rules)."""
    lo, hi = _year_bounds(year)
    parts: list[str] = []
    params: list[object] = []
    if DataCategory.MESSAGES in scope.categories:
        parts.append(
            "SELECT sent_local AS local FROM messages WHERE sent_local >= ? AND sent_local < ?"
        )
        params += [lo, hi]
    kinds = (
        *(FACETIME_KINDS if DataCategory.FACETIME in scope.categories else ()),
        *(("phone",) if DataCategory.PHONE in scope.categories else ()),
    )
    if kinds:
        parts.append(
            "SELECT started_local AS local FROM calls"  # noqa: S608 - fixed fragments
            f" WHERE started_local >= ? AND started_local < ? AND kind IN ({_marks(kinds)})"
        )
        params += [lo, hi, *kinds]
    if not parts:
        return []
    union = " UNION ALL ".join(parts)
    return [r[0] for r in conn.execute(f"SELECT local FROM ({union}) ORDER BY local", params)]  # noqa: S608


def coverage(conn: sqlite3.Connection, year: int, scope: AnalysisScope, tz: str) -> Coverage:
    events = _event_days(conn, year, scope)
    if not events:
        raise YearNotFoundError(year)
    days = sorted({date.fromisoformat(e[:10]) for e in events})
    # Gaps include the stretches before the first and after the last event in the year.
    bounds = [date(year, 1, 1) - timedelta(days=1), *days, date(year + 1, 1, 1)]
    longest_gap = max((b - a).days - 1 for a, b in pairwise(bounds))
    first, last = days[0], days[-1]
    gap_note = first > date(year, 1, 31) or last < date(year, 12, 1) or longest_gap > 30
    in_progress = (
        scope.today is not None and scope.today.year == year and (scope.today < date(year, 12, 31))
    )
    sources = scope.source_inputs()
    status_of = {s.category: s.status for s in sources}
    unavailable = {
        group: next((str(status_of[c]) for c in needs if c not in scope.categories), "disabled")
        for group, needs in METRIC_GROUPS.items()
        if not needs <= scope.categories
    }
    return Coverage(
        first_event_local=events[0],
        last_event_local=events[-1],
        days_in_year=_days_in_year(year),
        days_with_events=len(days),
        longest_gap_days=longest_gap,
        text_analytics_enabled=scope.text_enabled,
        note_required=gap_note,
        year_in_progress=in_progress,
        as_of_local_date=scope.today.isoformat() if scope.today else None,
        completeness=scope.completeness,
        sources=source_coverage(conn, sources, year),
        unavailable=unavailable,
        notices=notices(
            mode=scope.mode,
            completeness=scope.completeness,
            sources=sources,
            year_in_progress=in_progress,
            first_event_local=events[0],
            last_event_local=events[-1],
            longest_gap_days=longest_gap,
            gap_note=gap_note,
        ),
    )


def provenance(conn: sqlite3.Connection, scope: AnalysisScope) -> Provenance:
    meta = dict(conn.execute("SELECT key, value FROM dataset_meta").fetchall())
    return Provenance(
        source=meta["source"],
        is_synthetic=meta["source"] == "synthetic",
        mode=scope.mode,
        generation=scope.generation,
        fingerprint=meta.get("fingerprint"),
        timezone=meta["timezone"],
        years_available=json.loads(meta["years"]),
    )


def dataset_timezone(conn: sqlite3.Connection) -> str:
    row = conn.execute("SELECT value FROM dataset_meta WHERE key = 'timezone'").fetchone()
    return str(row[0]) if row else "UTC"


def compute_wrapped(
    conn: sqlite3.Connection, year: int, scope: AnalysisScope | None = None
) -> WrappedInput:
    """Every metric the Wrapped story shows, for one year. Raises YearNotFoundError."""
    scope = scope or AnalysisScope()
    if scope.mode is DataMode.SYNTHETIC:
        meta_source = conn.execute("SELECT value FROM dataset_meta WHERE key = 'source'").fetchone()
        if meta_source is None or meta_source[0] != "synthetic":
            raise ValueError("Synthetic-mode analysis needs a synthetic store.")
    tz = dataset_timezone(conn)
    cov = coverage(conn, year, scope, tz)
    f = _Filter.build(conn, year, scope)
    names = _names(conn)
    has_messages = DataCategory.MESSAGES in scope.categories

    volume = message_volume(conn, f) if has_messages else None
    direct = _direct_messages(conn, f) if has_messages else []
    calls = _answered_calls(conn, f)
    contact_days = _contact_days(direct, calls) if has_messages else {}
    ppl = people(names, direct, calls, contact_days, scope, f) if has_messages else None
    act = activity(conn, f) if has_messages else None
    double_text = double_text_share(direct) if has_messages else None
    text = text_metrics(conn, *f.messages()) if scope.text_enabled else None
    facetime = facetime_summary(conn, f, scope, names)
    archetype = choose_archetype(
        {
            "activity.night_share": act.night_share if act and volume and volume.sent else None,
            "facetime.total_hours": facetime.total_seconds / 3600 if facetime else None,
            "contacts.two_way_count": float(ppl.two_way_count) if ppl else None,
            "contacts.top3_share": ppl.top3_share if ppl and ppl.direct_messages else None,
            "messages.double_text_share": double_text,
            "text.median_sent_length": text.median_sent_length if text else None,
            "text.laughter_share": text.laughter_share if text else None,
        },
        text_enabled=scope.text_enabled,
    )
    return WrappedInput(
        year=year,
        provenance=provenance(conn, scope),
        coverage=cov,
        metrics=WrappedMetrics(
            messages=volume,
            facetime=facetime,
            people=ppl,
            streak=longest_streak(names, contact_days, scope) if has_messages else None,
            activity=act,
            double_text_share=double_text,
            text=text,
            archetype=archetype,
        ),
    )


def usable_from(statuses: Mapping[DataCategory, SourceStatus]) -> frozenset[DataCategory]:
    return frozenset(c for c, s in statuses.items() if s in USABLE_STATUSES)
