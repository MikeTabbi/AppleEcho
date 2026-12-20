"""Coverage, missing sources, contact rules and text metrics in the metric layer."""

import sqlite3
from collections.abc import Iterator
from datetime import date
from pathlib import Path

import pytest

from appleecho.metrics import compute_wrapped
from appleecho.metrics.coverage import SourceInput
from appleecho.metrics.text import LAUGHTER, grapheme_length
from appleecho.metrics.wrapped import AnalysisScope
from appleecho.providers import Completeness, DataCategory, DataMode, PermissionState, SourceStatus
from appleecho.store import open_store, schema_sql

ALL_META = frozenset(DataCategory) - {DataCategory.MESSAGE_CONTENT}


@pytest.fixture(scope="module")
def synthetic(dataset_path: Path) -> Iterator[sqlite3.Connection]:
    with open_store(dataset_path) as conn:
        yield conn


def scope(**kwargs: object) -> AnalysisScope:
    return AnalysisScope(**kwargs)  # type: ignore[arg-type]


# ── Coverage ─────────────────────────────────────────────────────────────────────────────────


def test_complete_synthetic_year(synthetic: sqlite3.Connection) -> None:
    cov = compute_wrapped(synthetic, 2025, scope(today=date(2026, 12, 19))).coverage
    assert cov.completeness is Completeness.COMPLETE
    assert cov.year_in_progress is False
    assert cov.note_required is False
    assert cov.notices == []
    messages = next(s for s in cov.sources if s.category is DataCategory.MESSAGES)
    assert messages.has_records_in_year is True
    assert messages.earliest_local and messages.earliest_local.startswith("2025-01-01")
    assert messages.record_count and messages.record_count > 0
    assert "messages.volume" in messages.supported_metrics


def test_year_in_progress_is_flagged(synthetic: sqlite3.Connection) -> None:
    cov = compute_wrapped(synthetic, 2026, scope(today=date(2026, 12, 19))).coverage
    assert cov.year_in_progress is True and cov.as_of_local_date == "2026-12-19"
    assert [n.code for n in cov.notices] == ["year_in_progress"]
    assert (
        compute_wrapped(synthetic, 2026, scope(today=date(2027, 1, 2))).coverage.year_in_progress
        is False
    )


def test_unknown_completeness_is_never_presented_as_complete(synthetic: sqlite3.Connection) -> None:
    cov = compute_wrapped(synthetic, 2025, scope(completeness=Completeness.UNKNOWN)).coverage
    assert cov.completeness is Completeness.UNKNOWN
    notice = next(n for n in cov.notices if n.code == "completeness_unknown")
    assert notice.title == "Full-year coverage is unverified."
    assert "locally available communication history" in notice.detail


def test_missing_facetime_is_null_not_zero(synthetic: sqlite3.Connection) -> None:
    w = compute_wrapped(synthetic, 2026, scope(categories=ALL_META - {DataCategory.FACETIME}))
    assert w.metrics.facetime is None
    assert w.coverage.unavailable["facetime.duration"] == "disabled"
    assert all(
        c.facetime_calls is None and c.facetime_seconds is None for c in w.metrics.people.top
    )
    assert all(c.phone_calls is not None for c in w.metrics.people.top)
    facetimer = next(c for c in w.metrics.archetype.candidates if c.id == "facetimer")
    assert facetimer.status == "missing_metric"  # not "below threshold": it was never measured
    assert any(n.code == "facetime_unavailable" for n in w.coverage.notices)


def test_missing_messages_leaves_message_metrics_null(synthetic: sqlite3.Connection) -> None:
    w = compute_wrapped(synthetic, 2026, scope(categories=frozenset({DataCategory.FACETIME})))
    m = w.metrics
    assert m.messages is None and m.people is None and m.activity is None and m.streak is None
    assert m.double_text_share is None
    assert m.facetime is not None  # calls still count
    assert m.archetype.winner == "facetimer"


def test_contacts_unavailable_hides_names_but_keeps_ranking(synthetic: sqlite3.Connection) -> None:
    full = compute_wrapped(synthetic, 2026)
    w = compute_wrapped(synthetic, 2026, scope(categories=ALL_META - {DataCategory.CONTACTS}))
    assert [c.contact_id for c in w.metrics.people.top] == [
        c.contact_id for c in full.metrics.people.top
    ]
    assert all(
        c.display_name is None and c.visibility == "name_unavailable" for c in w.metrics.people.top
    )
    assert w.metrics.streak.display_name is None
    assert w.metrics.facetime.longest_call.contact_name is None
    assert any(
        n.title == "Messages are available, but contact names are not." for n in w.coverage.notices
    )


def test_partial_coverage_from_a_short_history(tmp_path: Path) -> None:
    conn = _tiny(tmp_path)
    for day in ("2024-03-01", "2024-03-02", "2024-06-20"):
        _msg(conn, 1, True, f"{day}T10:00:00+00:00")
        _msg(conn, 1, False, f"{day}T10:01:00+00:00")
    cov = compute_wrapped(conn, 2024, scope(completeness=Completeness.UNKNOWN)).coverage
    assert cov.note_required is True
    assert cov.longest_gap_days >= 30
    gap = next(n for n in cov.notices if n.code == "records_may_be_missing")
    assert "1 March" in gap.detail and "20 June" in gap.detail


def test_reported_source_states_drive_the_notices(synthetic: sqlite3.Connection) -> None:
    sources = tuple(
        SourceInput(
            category=c,
            status=SourceStatus.PERMISSION_DENIED
            if c is DataCategory.FACETIME
            else SourceStatus.AVAILABLE,
            reason="x",
            permission=PermissionState.DENIED
            if c is DataCategory.FACETIME
            else PermissionState.GRANTED,
            completeness=Completeness.UNKNOWN,
        )
        for c in DataCategory
    )
    w = compute_wrapped(
        synthetic,
        2025,
        scope(
            categories=ALL_META - {DataCategory.FACETIME},
            sources=sources,
            completeness=Completeness.UNKNOWN,
        ),
    )
    notice = next(n for n in w.coverage.notices if n.code == "facetime_unavailable")
    assert notice.detail.startswith("macOS has not allowed AppleEcho to read FaceTime history.")
    facetime = next(s for s in w.coverage.sources if s.category is DataCategory.FACETIME)
    assert facetime.record_count is None  # an unusable source is not even counted


# ── Contact rules ────────────────────────────────────────────────────────────────────────────


def test_hide_name_and_hide_identity(synthetic: sqlite3.Connection) -> None:
    top = compute_wrapped(synthetic, 2026).metrics.people.top
    a, b = top[0].contact_id, top[1].contact_id
    w = compute_wrapped(synthetic, 2026, scope(rules={a: "hide_name", b: "hide_identity"}))
    first, second = w.metrics.people.top[0], w.metrics.people.top[1]
    assert first.contact_id == a and first.display_name is None and first.messages_sent is not None
    assert second.contact_id is None and second.display_name is None
    assert second.messages_total == top[1].messages_total  # the ranking itself is unchanged
    assert second.busiest_month is None and second.days_in_touch is None


def test_exclude_individual_keeps_totals_but_removes_the_person(
    synthetic: sqlite3.Connection,
) -> None:
    full = compute_wrapped(synthetic, 2026)
    streaker = full.metrics.streak.contact_id
    w = compute_wrapped(synthetic, 2026, scope(rules={streaker: "exclude_individual"}))
    assert w.metrics.messages == full.metrics.messages  # aggregates unchanged
    assert w.metrics.facetime.total_seconds == full.metrics.facetime.total_seconds
    assert streaker not in [c.contact_id for c in w.metrics.people.top]
    assert w.metrics.streak.contact_id != streaker
    assert len(w.metrics.people.top) == 5  # the next person moves up


def test_exclude_all_removes_their_interactions_from_every_total(
    synthetic: sqlite3.Connection,
) -> None:
    full = compute_wrapped(synthetic, 2026)
    target = full.metrics.people.top[0]
    w = compute_wrapped(synthetic, 2026, scope(rules={target.contact_id: "exclude_all"}))
    assert w.metrics.messages.total < full.metrics.messages.total - target.messages_total + 1
    assert target.contact_id not in [c.contact_id for c in w.metrics.people.top]
    assert (
        w.metrics.people.direct_messages
        == full.metrics.people.direct_messages - target.messages_total
    )
    if full.metrics.facetime.longest_call.contact_id == target.contact_id:
        assert w.metrics.facetime.longest_call.contact_id != target.contact_id


def test_longest_call_attribution_respects_rules(synthetic: sqlite3.Connection) -> None:
    caller = compute_wrapped(synthetic, 2026).metrics.facetime.longest_call.contact_id
    assert caller is not None
    excluded = compute_wrapped(synthetic, 2026, scope(rules={caller: "exclude_individual"}))
    call = excluded.metrics.facetime.longest_call
    assert (
        call.contact_id is None
        and call.contact_name is None
        and call.contact_visibility == "excluded"
    )
    hidden = compute_wrapped(
        synthetic, 2026, scope(rules={caller: "hide_name"})
    ).metrics.facetime.longest_call
    assert hidden.contact_id == caller and hidden.contact_name is None


# ── Text metrics ─────────────────────────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("text", "length"),
    [
        ("hello", 5),
        ("café", 4),
        ("cafe\u0301", 4),  # combining accent
        ("❤️", 1),  # heart + variation selector
        ("👍🏽", 1),  # skin tone
        ("👩‍👩‍👧", 1),  # ZWJ family
        ("🇺🇸🇯🇵", 2),  # two flags
        ("", 0),
    ],
)
def test_grapheme_length(text: str, length: int) -> None:
    assert grapheme_length(text) == length


@pytest.mark.parametrize(
    ("text", "laughs"),
    [("haha yes", True), ("HAHAHA", True), ("lol", True), ("so funny 😂", True), ("🤣", True),
     ("aha", False), ("lollipop", False), ("shah", False), ("ha", False), ("hahah", False)],
)  # fmt: skip
def test_laughter(text: str, laughs: bool) -> None:
    assert bool(LAUGHTER.search(text)) is laughs


def test_text_metrics_only_with_content_enabled(synthetic: sqlite3.Connection) -> None:
    assert compute_wrapped(synthetic, 2026).metrics.text is None
    on = compute_wrapped(synthetic, 2026, scope(categories=frozenset(DataCategory)))
    assert on.metrics.text is not None and on.coverage.text_analytics_enabled
    assert on.metrics.text.median_sent_length and on.metrics.text.median_sent_length > 0
    statuses = {c.id: c.status for c in on.metrics.archetype.candidates}
    assert "needs_text_consent" not in statuses.values()


def test_synthetic_analysis_refuses_a_real_store(tmp_path: Path) -> None:
    conn = _tiny(tmp_path, source="apple-local")
    _msg(conn, 1, True, "2024-01-01T10:00:00+00:00")
    with pytest.raises(ValueError):
        compute_wrapped(conn, 2024)
    assert compute_wrapped(conn, 2024, scope(mode=DataMode.REAL)).provenance.source == "apple-local"


# ── Helpers ──────────────────────────────────────────────────────────────────────────────────


def _tiny(tmp_path: Path, source: str = "synthetic") -> sqlite3.Connection:
    conn = sqlite3.connect(tmp_path / "tiny.db")
    conn.row_factory = sqlite3.Row
    conn.executescript(schema_sql())
    conn.executemany(
        "INSERT INTO dataset_meta VALUES (?, ?)",
        [("source", source), ("timezone", "UTC"), ("years", "[2024]")],
    )
    conn.execute("INSERT INTO contacts VALUES (1, 'Ada Test')")
    conn.execute("INSERT INTO conversations VALUES (1, 'direct', NULL)")
    conn.execute("INSERT INTO conversation_participants VALUES (1, 1)")
    return conn


_counter = iter(range(1, 10_000_000))


def _msg(conn: sqlite3.Connection, conv: int, mine: bool, local: str) -> None:
    conn.execute(
        "INSERT INTO messages (conversation_id, is_from_me, sender_contact_id, sent_utc,"
        " sent_local, service) VALUES (?, ?, ?, ?, ?, 'iMessage')",
        (conv, int(mine), None if mine else conv, next(_counter), local),
    )
