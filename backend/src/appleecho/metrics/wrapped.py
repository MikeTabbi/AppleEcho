"""Metrics for AppleEcho Wrapped, computed from the normalized store for one calendar year.

Definitions: docs/METRIC_DEFINITIONS.md. Each function takes a read-only connection and a year and
returns exact values. A metric that cannot be computed is absent (``None``), never zero or a guess.
Local calendar maths uses the stored local timestamps:
day = substr(x, 1, 10), hour = substr(x, 12, 2).
"""

import json
import sqlite3
from collections import defaultdict
from datetime import date, timedelta
from itertools import pairwise
from typing import Literal

from pydantic import BaseModel

from appleecho.metrics.archetypes import ArchetypeResult, choose_archetype
from appleecho.metrics.comparisons import Comparison, duration_comparison

#: Sent messages between 22:00 and 04:59 local time count as late night.
NIGHT_HOURS = frozenset({22, 23, 0, 1, 2, 3, 4})
#: A follow-up is a message sent at least this long after the previous one in the same turn.
DOUBLE_TEXT_GAP_SECONDS = 120
FACETIME_KINDS = ("facetime_video", "facetime_audio")


class YearNotFoundError(LookupError):
    """The store has no events in the requested year."""


# ── Models (the JSON contract; mirrored in frontend/src/wrapped/engine/types.ts) ─────────────


class Provenance(BaseModel):
    source: Literal["synthetic", "apple-local"]
    is_synthetic: bool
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
    contact_id: int | None  # revealed on screen only when the user asks
    contact_name: str | None  # None for an unknown caller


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
    contact_id: int
    rank: int
    display_name: str
    messages_sent: int
    messages_received: int
    messages_total: int
    share_of_direct: float  # of all direct messages in the year
    facetime_calls: int  # answered
    facetime_seconds: int
    phone_calls: int  # answered
    phone_seconds: int
    days_in_touch: int  # local days with a direct message or an answered call
    longest_streak_days: int
    busiest_month: int  # 1-12; ties: the earlier month


class Streak(BaseModel):
    contact_id: int
    display_name: str
    days: int
    start: str
    end: str


class Activity(BaseModel):
    messages_by_hour: list[int]  # 24 local hours
    calls_by_hour: list[int]
    by_hour: list[int]  # messages plus calls started
    peak_hour: int  # ties: the earlier hour
    night_share: float  # sent messages 22:00-04:59 / all sent


class People(BaseModel):
    direct_messages: int
    two_way_count: int
    top3_share: float
    top: list[ContactDetail]


class WrappedMetrics(BaseModel):
    messages: MessageVolume
    facetime: FaceTimeSummary | None  # absent without an answered FaceTime call
    people: People
    streak: Streak | None
    activity: Activity
    double_text_share: float | None
    archetype: ArchetypeResult


class WrappedInput(BaseModel):
    year: int
    provenance: Provenance
    coverage: Coverage
    metrics: WrappedMetrics


# ── Helpers ──────────────────────────────────────────────────────────────────────────────────


def _year_bounds(year: int) -> tuple[str, str]:
    """Half-open range over ISO local timestamps: [year-01-01, (year+1)-01-01)."""
    return f"{year:04d}-01-01", f"{year + 1:04d}-01-01"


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


def _contact_name(conn: sqlite3.Connection, contact_id: int | None) -> str | None:
    if contact_id is None:
        return None
    row = conn.execute("SELECT display_name FROM contacts WHERE id = ?", (contact_id,)).fetchone()
    return row[0] if row else None


# ── Metric functions ─────────────────────────────────────────────────────────────────────────


def message_volume(conn: sqlite3.Connection, year: int) -> MessageVolume:
    lo, hi = _year_bounds(year)
    row = conn.execute(
        "SELECT COUNT(*), COALESCE(SUM(is_from_me), 0) FROM messages"
        " WHERE sent_local >= ? AND sent_local < ?",
        (lo, hi),
    ).fetchone()
    services = conn.execute(
        "SELECT service, COUNT(*) FROM messages WHERE sent_local >= ? AND sent_local < ?"
        " GROUP BY service ORDER BY service",
        (lo, hi),
    ).fetchall()
    total, sent = int(row[0]), int(row[1])
    return MessageVolume(
        total=total,
        sent=sent,
        received=total - sent,
        by_service={str(s): int(n) for s, n in services},
    )


def facetime_summary(conn: sqlite3.Connection, year: int) -> FaceTimeSummary | None:
    lo, hi = _year_bounds(year)
    rows = conn.execute(
        "SELECT id, kind, direction, answered, started_local, duration_seconds, contact_id"
        " FROM calls WHERE kind IN (?, ?) AND started_local >= ? AND started_local < ?"
        " ORDER BY started_utc, id",
        (*FACETIME_KINDS, lo, hi),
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
    return FaceTimeSummary(
        calls=len(answered),
        total_seconds=total,
        unanswered=len(rows) - len(answered),
        by_kind=by_kind,
        longest_call=LongestCall(
            contact_name=_contact_name(conn, longest["contact_id"]),
            call_id=longest["id"],
            duration_seconds=longest["duration_seconds"],
            started_local=longest["started_local"],
            kind=longest["kind"],
            direction=longest["direction"],
            contact_id=longest["contact_id"],
        ),
        comparison=duration_comparison(total),
    )


def _direct_messages(conn: sqlite3.Connection, year: int) -> list[sqlite3.Row]:
    """Direct-conversation messages in the year, with the other person's contact id."""
    lo, hi = _year_bounds(year)
    return conn.execute(
        """
        SELECT m.conversation_id, p.contact_id, m.is_from_me, m.sent_utc, m.sent_local, m.id
        FROM messages m
        JOIN conversations c ON c.id = m.conversation_id AND c.kind = 'direct'
        JOIN conversation_participants p ON p.conversation_id = m.conversation_id
        WHERE m.sent_local >= ? AND m.sent_local < ?
        ORDER BY m.conversation_id, m.sent_utc, m.id
        """,
        (lo, hi),
    ).fetchall()


def _answered_calls(conn: sqlite3.Connection, year: int) -> list[sqlite3.Row]:
    lo, hi = _year_bounds(year)
    return conn.execute(
        "SELECT contact_id, kind, started_local, duration_seconds FROM calls"
        " WHERE answered = 1 AND contact_id IS NOT NULL"
        " AND started_local >= ? AND started_local < ?",
        (lo, hi),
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
    conn: sqlite3.Connection,
    year: int,
    direct: list[sqlite3.Row],
    calls: list[sqlite3.Row],
    contact_days: dict[int, set[date]],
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
    names = dict(conn.execute("SELECT id, display_name FROM contacts").fetchall())

    top: list[ContactDetail] = []
    for rank, cid in enumerate(ranking[:limit], start=1):
        run = _longest_run(contact_days[cid])
        month_counts = months[cid]
        busiest = min(month_counts, key=lambda m: (-month_counts[m], m))
        top.append(
            ContactDetail(
                contact_id=cid,
                rank=rank,
                display_name=names[cid],
                messages_sent=sent[cid],
                messages_received=received[cid],
                messages_total=sent[cid] + received[cid],
                share_of_direct=(sent[cid] + received[cid]) / total_direct,
                facetime_calls=call_totals[cid]["facetime"][0],
                facetime_seconds=call_totals[cid]["facetime"][1],
                phone_calls=call_totals[cid]["phone"][0],
                phone_seconds=call_totals[cid]["phone"][1],
                days_in_touch=len(contact_days[cid]),
                longest_streak_days=run[0] if run else 0,
                busiest_month=busiest,
            )
        )

    top3 = sum(sent[c] + received[c] for c in ranking[:3])
    return People(
        direct_messages=total_direct,
        two_way_count=sum(1 for c in contacts if sent[c] > 0 and received[c] > 0),
        top3_share=top3 / total_direct if total_direct else 0.0,
        top=top,
    )


def longest_streak(conn: sqlite3.Connection, contact_days: dict[int, set[date]]) -> Streak | None:
    """Longest run of consecutive days in touch with one person; ties: the run ending latest."""
    best: tuple[int, date, date, int] | None = None
    for cid in sorted(contact_days):
        run = _longest_run(contact_days[cid])
        if run is None:
            continue
        if best is None or (run[0], run[2]) > (best[0], best[2]):
            best = (*run, cid)
    if best is None:
        return None
    days, start, end, cid = best
    name = conn.execute("SELECT display_name FROM contacts WHERE id = ?", (cid,)).fetchone()[0]
    return Streak(
        contact_id=cid, display_name=name, days=days, start=start.isoformat(), end=end.isoformat()
    )


def activity(conn: sqlite3.Connection, year: int) -> Activity:
    lo, hi = _year_bounds(year)
    messages = [0] * 24
    calls = [0] * 24
    sent_total = sent_night = 0
    for hour, is_from_me, n in conn.execute(
        "SELECT CAST(substr(sent_local, 12, 2) AS INTEGER), is_from_me, COUNT(*) FROM messages"
        " WHERE sent_local >= ? AND sent_local < ? GROUP BY 1, 2",
        (lo, hi),
    ):
        messages[hour] += n
        if is_from_me:
            sent_total += n
            if hour in NIGHT_HOURS:
                sent_night += n
    for hour, n in conn.execute(
        "SELECT CAST(substr(started_local, 12, 2) AS INTEGER), COUNT(*) FROM calls"
        " WHERE started_local >= ? AND started_local < ? GROUP BY 1",
        (lo, hi),
    ):
        calls[hour] += n
    by_hour = [m + c for m, c in zip(messages, calls, strict=True)]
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


def coverage(conn: sqlite3.Connection, year: int, *, text_enabled: bool) -> Coverage:
    lo, hi = _year_bounds(year)
    rows = conn.execute(
        "SELECT DISTINCT substr(local, 1, 10) FROM ("
        " SELECT sent_local AS local FROM messages WHERE sent_local >= ? AND sent_local < ?"
        " UNION ALL"
        " SELECT started_local FROM calls WHERE started_local >= ? AND started_local < ?)"
        " ORDER BY 1",
        (lo, hi, lo, hi),
    ).fetchall()
    if not rows:
        raise YearNotFoundError(year)
    days = [date.fromisoformat(r[0]) for r in rows]
    edges = conn.execute(
        "SELECT MIN(local), MAX(local) FROM ("
        " SELECT sent_local AS local FROM messages WHERE sent_local >= ? AND sent_local < ?"
        " UNION ALL"
        " SELECT started_local FROM calls WHERE started_local >= ? AND started_local < ?)",
        (lo, hi, lo, hi),
    ).fetchone()
    # Gaps include the stretches before the first and after the last event in the year.
    bounds = [date(year, 1, 1) - timedelta(days=1), *days, date(year + 1, 1, 1)]
    longest_gap = max((b - a).days - 1 for a, b in pairwise(bounds))
    first, last = days[0], days[-1]
    return Coverage(
        first_event_local=edges[0],
        last_event_local=edges[1],
        days_in_year=_days_in_year(year),
        days_with_events=len(days),
        longest_gap_days=longest_gap,
        text_analytics_enabled=text_enabled,
        note_required=first > date(year, 1, 31) or last < date(year, 12, 1) or longest_gap > 30,
    )


def provenance(conn: sqlite3.Connection) -> Provenance:
    meta = {row[0]: row[1] for row in conn.execute("SELECT key, value FROM dataset_meta")}
    return Provenance(
        source=meta["source"],
        is_synthetic=meta["source"] == "synthetic",
        fingerprint=meta.get("fingerprint"),
        timezone=meta["timezone"],
        years_available=json.loads(meta["years"]),
    )


def compute_wrapped(
    conn: sqlite3.Connection, year: int, *, text_enabled: bool = False
) -> WrappedInput:
    """Every metric the Wrapped prototype shows, for one year. Raises YearNotFoundError."""
    cov = coverage(conn, year, text_enabled=text_enabled)
    direct = _direct_messages(conn, year)
    calls = _answered_calls(conn, year)
    contact_days = _contact_days(direct, calls)
    volume = message_volume(conn, year)
    facetime = facetime_summary(conn, year)
    ppl = people(conn, year, direct, calls, contact_days)
    act = activity(conn, year)
    double_text = double_text_share(direct)
    archetype = choose_archetype(
        {
            "activity.night_share": act.night_share if volume.sent else None,
            "facetime.total_hours": facetime.total_seconds / 3600 if facetime else None,
            "contacts.two_way_count": float(ppl.two_way_count),
            "contacts.top3_share": ppl.top3_share if ppl.direct_messages else None,
            "messages.double_text_share": double_text,
            # Text metrics stay absent: text analytics is off unless the user enables it.
        },
        text_enabled=text_enabled,
    )
    return WrappedInput(
        year=year,
        provenance=provenance(conn),
        coverage=cov,
        metrics=WrappedMetrics(
            messages=volume,
            facetime=facetime,
            people=ppl,
            streak=longest_streak(conn, contact_days),
            activity=act,
            double_text_share=double_text,
            archetype=archetype,
        ),
    )
