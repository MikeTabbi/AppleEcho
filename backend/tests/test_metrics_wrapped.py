"""Wrapped metrics against the synthetic dataset.

Three layers of checking:
1. exact reference values measured in Phase 1 and the planted storylines
   (docs/METRIC_DEFINITIONS.md);
2. an independent oracle: the same definitions recomputed in plain Python from the generated
   records, without SQL, for both years;
3. edge cases on small hand-built stores (ties, empty years, follow-up gaps).
"""

import sqlite3
from collections import Counter, defaultdict
from collections.abc import Iterator
from datetime import date, timedelta
from itertools import pairwise
from pathlib import Path

import pytest

from appleecho.metrics import WrappedInput, YearNotFoundError, compute_wrapped
from appleecho.metrics.wrapped import _longest_run, double_text_share
from appleecho.store import open_store, schema_sql
from appleecho.synthetic import SyntheticDataset

YEARS = (2025, 2026)


@pytest.fixture(scope="module")
def wrapped(dataset_path: Path) -> dict[int, WrappedInput]:
    with open_store(dataset_path) as conn:
        return {year: compute_wrapped(conn, year) for year in YEARS}


# ── 1. Reference values and planted storylines (2026) ────────────────────────────────────────


def test_2026_message_volume_matches_reference(wrapped: dict[int, WrappedInput]) -> None:
    m = wrapped[2026].metrics.messages
    assert (m.total, m.sent, m.received) == (17_809, 7_952, 9_857)
    assert m.sent + m.received == m.total
    assert sum(m.by_service.values()) == m.total


def test_2025_message_volume(wrapped: dict[int, WrappedInput]) -> None:
    m = wrapped[2025].metrics.messages
    assert m.total == 14_925
    assert m.sent + m.received == m.total


def test_2026_facetime_matches_reference(wrapped: dict[int, WrappedInput]) -> None:
    ft = wrapped[2026].metrics.facetime
    assert ft is not None
    assert (ft.calls, ft.total_seconds, ft.unanswered) == (479, 559_175, 125)
    assert sum(k.calls for k in ft.by_kind.values()) == ft.calls
    assert sum(k.seconds for k in ft.by_kind.values()) == ft.total_seconds


def test_marathon_call_is_the_longest(
    wrapped: dict[int, WrappedInput], dataset: SyntheticDataset
) -> None:
    longest = wrapped[2026].metrics.facetime.longest_call
    story = dataset.storylines
    assert longest.duration_seconds == story.marathon_seconds == 17_232  # 4 h 47 min 12 s
    assert longest.call_id == story.marathon_call_id
    assert longest.contact_id == story.facetime_contact_id
    names = {c.id: c.display_name for c in dataset.contacts}
    assert longest.contact_name == names[story.facetime_contact_id]
    assert longest.started_local.startswith("2026-07-18T21:12")
    assert longest.kind == "facetime_video"


def test_planted_streak_is_found(
    wrapped: dict[int, WrappedInput], dataset: SyntheticDataset
) -> None:
    streak = wrapped[2026].metrics.streak
    story = dataset.storylines
    assert streak is not None
    assert streak.contact_id == story.streak_contact_id
    assert (streak.days, streak.start, streak.end) == (214, "2026-02-09", "2026-09-10")
    top = {c.contact_id: c for c in wrapped[2026].metrics.people.top}
    assert top[story.streak_contact_id].longest_streak_days == 214


def test_2026_people_match_reference(wrapped: dict[int, WrappedInput]) -> None:
    p = wrapped[2026].metrics.people
    assert p.direct_messages == 12_396
    assert p.two_way_count == 32
    assert round(p.top3_share * 100, 1) == 53.9
    assert [c.rank for c in p.top] == [1, 2, 3, 4, 5]


def test_2026_night_share_matches_reference(wrapped: dict[int, WrappedInput]) -> None:
    assert round(wrapped[2026].metrics.activity.night_share * 100, 1) == 14.0


def test_facetime_comparison_is_exact(wrapped: dict[int, WrappedInput]) -> None:
    comparison = wrapped[2026].metrics.facetime.comparison
    assert comparison is not None
    assert comparison.unit == "day"
    assert comparison.exact_ratio == pytest.approx(559_175 / 86_400)
    assert comparison.label == "6.5 days"


def test_archetype_is_the_facetimer_in_both_years(wrapped: dict[int, WrappedInput]) -> None:
    for year in YEARS:
        result = wrapped[year].metrics.archetype
        assert result.winner == "facetimer"
        by_id = {c.id: c for c in result.candidates}
        assert by_id["facetimer"].value == pytest.approx(
            wrapped[year].metrics.facetime.total_seconds / 3600
        )
        # Text analytics is off by default, so text-based archetypes are not computed.
        for text_id in ("storyteller", "minimalist", "comedian"):
            assert by_id[text_id].status == "needs_text_consent"
            assert by_id[text_id].value is None


def test_coverage_is_complete_for_synthetic_years(wrapped: dict[int, WrappedInput]) -> None:
    for year in YEARS:
        cov = wrapped[year].coverage
        assert cov.days_with_events == cov.days_in_year == 365
        assert cov.longest_gap_days == 0
        assert cov.note_required is False
        assert cov.text_analytics_enabled is False
        assert cov.first_event_local.startswith(f"{year}-01-01")


def test_provenance_is_labelled_synthetic(
    wrapped: dict[int, WrappedInput], dataset: SyntheticDataset
) -> None:
    prov = wrapped[2026].provenance
    assert prov.is_synthetic is True
    assert prov.fingerprint == dataset.fingerprint()
    assert prov.years_available == [2025, 2026]


def test_missing_year_raises(dataset_path: Path) -> None:
    with open_store(dataset_path) as conn, pytest.raises(YearNotFoundError):
        compute_wrapped(conn, 2019)


# ── 2. Independent oracle over the generated records ─────────────────────────────────────────


def _in_year(local: str, year: int) -> bool:
    return local.startswith(f"{year}-")


@pytest.mark.parametrize("year", YEARS)
def test_volume_and_facetime_match_oracle(
    year: int, wrapped: dict[int, WrappedInput], dataset: SyntheticDataset
) -> None:
    msgs = [m for m in dataset.messages if _in_year(m.sent_local, year)]
    m = wrapped[year].metrics.messages
    assert m.total == len(msgs)
    assert m.sent == sum(1 for x in msgs if x.is_from_me)
    assert m.by_service == dict(Counter(x.service for x in msgs))

    ft_calls = [c for c in dataset.calls if c.kind != "phone" and _in_year(c.started_local, year)]
    answered = [c for c in ft_calls if c.answered]
    ft = wrapped[year].metrics.facetime
    assert ft.calls == len(answered)
    assert ft.total_seconds == sum(c.duration_seconds for c in answered)
    assert ft.unanswered == len(ft_calls) - len(answered)
    longest = min(answered, key=lambda c: (-c.duration_seconds, c.started_utc))
    assert ft.longest_call.call_id == longest.id


def _oracle_people(dataset: SyntheticDataset, year: int):
    direct = {c.id: c.participant_ids[0] for c in dataset.conversations if c.kind == "direct"}
    sent: Counter[int] = Counter()
    received: Counter[int] = Counter()
    days: dict[int, set[date]] = defaultdict(set)
    for m in dataset.messages:
        if m.conversation_id in direct and _in_year(m.sent_local, year):
            cid = direct[m.conversation_id]
            (sent if m.is_from_me else received)[cid] += 1
            days[cid].add(date.fromisoformat(m.sent_local[:10]))
    secs: Counter[int] = Counter()
    for c in dataset.calls:
        if c.answered and c.contact_id is not None and _in_year(c.started_local, year):
            secs[c.contact_id] += c.duration_seconds
            days[c.contact_id].add(date.fromisoformat(c.started_local[:10]))
    return direct, sent, received, secs, days


@pytest.mark.parametrize("year", YEARS)
def test_people_match_oracle(
    year: int, wrapped: dict[int, WrappedInput], dataset: SyntheticDataset
) -> None:
    _, sent, received, secs, days = _oracle_people(dataset, year)
    people = set(sent) | set(received)
    ranking = sorted(people, key=lambda c: (-(sent[c] + received[c]), -secs[c], c))
    p = wrapped[year].metrics.people
    assert [c.contact_id for c in p.top] == ranking[:5]
    total = sum(sent.values()) + sum(received.values())
    assert p.direct_messages == total
    assert p.two_way_count == sum(1 for c in people if sent[c] and received[c])
    assert p.top3_share == pytest.approx(sum(sent[c] + received[c] for c in ranking[:3]) / total)
    for detail in p.top:
        cid = detail.contact_id
        assert (detail.messages_sent, detail.messages_received) == (sent[cid], received[cid])
        assert detail.days_in_touch == len(days[cid])
        assert detail.facetime_seconds + detail.phone_seconds == secs[cid]


@pytest.mark.parametrize("year", YEARS)
def test_streak_matches_oracle(
    year: int, wrapped: dict[int, WrappedInput], dataset: SyntheticDataset
) -> None:
    *_, days = _oracle_people(dataset, year)
    best = (0, date.min)
    for cid_days in days.values():
        ordered = sorted(cid_days)
        run_start = ordered[0]
        for prev, cur in zip(ordered, [*ordered[1:], None], strict=True):
            if cur is None or cur != prev + timedelta(days=1):
                best = max(best, ((prev - run_start).days + 1, prev))  # ties: later end wins
                run_start = cur
    streak = wrapped[year].metrics.streak
    assert (streak.days, streak.end) == (best[0], best[1].isoformat())


@pytest.mark.parametrize("year", YEARS)
def test_activity_matches_oracle(
    year: int, wrapped: dict[int, WrappedInput], dataset: SyntheticDataset
) -> None:
    by_hour = [0] * 24
    sent = night = 0
    for m in dataset.messages:
        if _in_year(m.sent_local, year):
            hour = int(m.sent_local[11:13])
            by_hour[hour] += 1
            if m.is_from_me:
                sent += 1
                night += hour >= 22 or hour < 5
    for c in dataset.calls:
        if _in_year(c.started_local, year):
            by_hour[int(c.started_local[11:13])] += 1
    act = wrapped[year].metrics.activity
    assert act.by_hour == by_hour
    assert sum(act.by_hour) == wrapped[year].metrics.messages.total + sum(
        1 for c in dataset.calls if _in_year(c.started_local, year)
    )
    assert act.peak_hour == by_hour.index(max(by_hour))
    assert act.night_share == pytest.approx(night / sent)


@pytest.mark.parametrize("year", YEARS)
def test_double_text_share_matches_oracle(
    year: int, wrapped: dict[int, WrappedInput], dataset: SyntheticDataset
) -> None:
    direct = {c.id for c in dataset.conversations if c.kind == "direct"}
    by_conv: dict[int, list] = defaultdict(list)
    for m in dataset.messages:
        if m.conversation_id in direct and _in_year(m.sent_local, year):
            by_conv[m.conversation_id].append(m)
    turns = follow = 0
    for msgs in by_conv.values():
        msgs.sort(key=lambda m: (m.sent_utc, m.id))
        run: list = []
        for m in [*msgs, None]:
            if m is not None and m.is_from_me:
                run.append(m)
                continue
            if run:
                turns += 1
                follow += any(b.sent_utc - a.sent_utc >= 120 for a, b in pairwise(run))
                run = []
    assert wrapped[year].metrics.double_text_share == pytest.approx(follow / turns)


# ── 3. Edge cases on small stores ────────────────────────────────────────────────────────────


@pytest.fixture
def tiny(tmp_path: Path) -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(tmp_path / "tiny.db")
    conn.row_factory = sqlite3.Row
    conn.executescript(schema_sql())
    conn.executemany(
        "INSERT INTO dataset_meta VALUES (?, ?)",
        [("source", "synthetic"), ("timezone", "UTC"), ("years", "[2024]")],
    )
    conn.executemany(
        "INSERT INTO contacts VALUES (?, ?)", [(1, "Ada Test"), (2, "Ben Test"), (3, "Cy Test")]
    )
    for cid in (1, 2, 3):
        conn.execute("INSERT INTO conversations VALUES (?, 'direct', NULL)", (cid,))
        conn.execute("INSERT INTO conversation_participants VALUES (?, ?)", (cid, cid))
    yield conn
    conn.close()


def _msg(conn: sqlite3.Connection, conv: int, mine: bool, local: str, utc: int) -> None:
    conn.execute(
        "INSERT INTO messages (conversation_id, is_from_me, sender_contact_id, sent_utc,"
        " sent_local, service) VALUES (?, ?, ?, ?, ?, 'iMessage')",
        (conv, int(mine), None if mine else conv, utc, local),
    )


def _call(conn: sqlite3.Connection, cid: int, kind: str, local: str, utc: int, secs: int) -> None:
    conn.execute(
        "INSERT INTO calls (contact_id, kind, direction, answered, started_utc, started_local,"
        " duration_seconds) VALUES (?, ?, 'outgoing', ?, ?, ?, ?)",
        (cid, kind, int(secs > 0), utc, local, secs),
    )


def test_ties_in_top_contacts_use_call_seconds_then_id(tiny: sqlite3.Connection) -> None:
    for cid in (1, 2, 3):
        _msg(tiny, cid, True, "2024-03-01T10:00:00+00:00", 1000 + cid)
        _msg(tiny, cid, False, "2024-03-01T10:05:00+00:00", 2000 + cid)
    _call(tiny, 3, "phone", "2024-03-02T10:00:00+00:00", 5000, 60)
    w = compute_wrapped(tiny, 2024)
    assert [c.contact_id for c in w.metrics.people.top] == [3, 1, 2]
    assert w.metrics.facetime is None  # no answered FaceTime: the metric is absent, not zero
    assert w.coverage.note_required is True  # only 2 days of data in the year


def test_longest_call_tie_goes_to_the_earliest(tiny: sqlite3.Connection) -> None:
    _msg(tiny, 1, True, "2024-01-01T09:00:00+00:00", 10)
    _call(tiny, 2, "facetime_audio", "2024-05-01T10:00:00+00:00", 9000, 600)
    _call(tiny, 1, "facetime_video", "2024-02-01T10:00:00+00:00", 5000, 600)
    ft = compute_wrapped(tiny, 2024).metrics.facetime
    assert ft is not None
    assert ft.longest_call.contact_id == 1
    assert ft.comparison is None  # 20 minutes: no unit gives a value from 1 to 100


def test_streak_tie_goes_to_the_run_ending_latest() -> None:
    days = {date(2024, 1, d) for d in (1, 2, 3, 10, 11, 12)}
    assert _longest_run(days) == (3, date(2024, 1, 10), date(2024, 1, 12))


def test_double_text_turns(tiny: sqlite3.Connection) -> None:
    # Turn 1: two messages 30 s apart (no follow-up). Reply. Turn 2: 3 minutes apart (follow-up).
    rows = [(True, 0), (True, 30), (False, 60), (True, 100), (True, 280)]
    for i, (mine, utc) in enumerate(rows):
        _msg(tiny, 1, mine, f"2024-04-01T10:00:{i:02d}+00:00", utc)
    direct = tiny.execute(
        "SELECT m.conversation_id, m.is_from_me, m.sent_utc FROM messages m ORDER BY sent_utc"
    ).fetchall()
    assert double_text_share(direct) == 0.5
    assert double_text_share([]) is None


def test_empty_year_is_reported_as_missing(tiny: sqlite3.Connection) -> None:
    with pytest.raises(YearNotFoundError):
        compute_wrapped(tiny, 2024)


@pytest.mark.parametrize("year", YEARS)
def test_frontend_fixtures_match_the_metric_functions(year: int, dataset_path: Path) -> None:
    """The frontend's tests use saved API output; it must equal what the backend computes now.

    Regenerate with ``uv run python -m appleecho.synthetic.export_fixtures``.
    """
    import json

    from appleecho.synthetic.export_fixtures import FIXTURE_SCOPE, WRAPPED_DIR

    with open_store(dataset_path) as conn:
        expected = compute_wrapped(conn, year, FIXTURE_SCOPE).model_dump(mode="json")
    fixture = WRAPPED_DIR / f"wrapped-{year}.synthetic.json"
    assert json.loads(fixture.read_text()) == expected
