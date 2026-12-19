"""Comparisons and archetype rules: pure functions, tested without a store."""

import pytest

from appleecho.metrics.archetypes import RULES, choose_archetype
from appleecho.metrics.comparisons import duration_comparison

HOUR = 3600


@pytest.mark.parametrize(
    ("seconds", "unit", "label"),
    [
        (559_175, "day", "6.5 days"),  # synthetic 2026 FaceTime total
        (24 * HOUR, "day", "1 day"),
        (100 * 24 * HOUR, "day", "100 days"),
        (101 * 24 * HOUR, "work_week", "60.6 40-hour work weeks"),
        (23 * HOUR, "film", "11.5 2-hour films"),
        (2 * HOUR, "film", "1 2-hour film"),
    ],
)
def test_comparison_picks_the_first_unit_in_range(seconds: int, unit: str, label: str) -> None:
    c = duration_comparison(seconds)
    assert c is not None
    assert (c.unit, c.label) == (unit, label)
    assert 1 <= c.value <= 100
    # Never exaggerates: the rounded value is within 0.05 of the exact ratio.
    assert abs(c.value - c.exact_ratio) <= 0.05


@pytest.mark.parametrize("seconds", [0, -5, 60, HOUR, 4000 * 40 * HOUR])
def test_comparison_is_absent_when_no_unit_fits(seconds: int) -> None:
    assert duration_comparison(seconds) is None


def _values(**overrides: float | None) -> dict[str, float | None]:
    base: dict[str, float | None] = {
        "activity.night_share": 0.1,
        "facetime.total_hours": 10.0,
        "contacts.two_way_count": 5.0,
        "contacts.top3_share": 0.3,
        "messages.double_text_share": 0.05,
    }
    base.update(overrides)
    return base


def test_no_archetype_when_nothing_clears_its_threshold() -> None:
    result = choose_archetype(_values(), text_enabled=False)
    assert result.winner is None
    assert all(c.status != "eligible" for c in result.candidates)


def test_highest_strength_wins() -> None:
    result = choose_archetype(
        _values(**{"activity.night_share": 0.45, "facetime.total_hours": 208.0}),
        text_enabled=False,
    )
    # Night Owl 1.5 vs FaceTimer 2.0
    assert result.winner == "facetimer"


def test_ties_go_to_table_order() -> None:
    result = choose_archetype(
        _values(**{"activity.night_share": 0.6, "contacts.two_way_count": 60.0}),
        text_enabled=False,
    )
    assert result.winner == "night_owl"  # both strength 2.0; Night Owl is listed first


def test_threshold_is_inclusive() -> None:
    result = choose_archetype(_values(**{"contacts.top3_share": 0.60}), text_enabled=False)
    assert result.winner == "loyalist"


def test_text_archetypes_need_consent() -> None:
    values = _values(**{"text.median_sent_length": 12.0})
    without = choose_archetype(values, text_enabled=False)
    assert without.winner is None
    with_consent = choose_archetype(values, text_enabled=True)
    assert with_consent.winner == "minimalist"  # ceiling rule: 20 / 12 = 1.67
    minimalist = next(c for c in with_consent.candidates if c.id == "minimalist")
    assert minimalist.strength == pytest.approx(20 / 12, abs=1e-4)


def test_missing_metric_is_reported_not_guessed() -> None:
    result = choose_archetype(_values(**{"facetime.total_hours": None}), text_enabled=False)
    facetimer = next(c for c in result.candidates if c.id == "facetimer")
    assert facetimer.status == "missing_metric"
    assert facetimer.value is None


def test_every_rule_is_described() -> None:
    assert len({r.id for r in RULES}) == len(RULES) == 8
    for rule in RULES:
        assert rule.rule.endswith(".")
        assert rule.threshold > 0
