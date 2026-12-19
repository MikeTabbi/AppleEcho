"""Plain-language comparisons for durations (docs/METRIC_DEFINITIONS.md, "Comparisons").

Rules: compute from the exact value with a fixed reference unit, pick the first unit (in the order
below) that gives a value from 1 to 100, round to one decimal, and say "about". The exact value is
always shown next to the comparison by the client.
"""

from dataclasses import dataclass

from pydantic import BaseModel


@dataclass(frozen=True, slots=True)
class ReferenceUnit:
    id: str
    singular: str
    plural: str
    seconds: int
    phrase: str  # completes "about 6.5 days {phrase}"


#: Checked in this order. Days read most naturally, so they win whenever they are in range.
REFERENCE_UNITS: tuple[ReferenceUnit, ...] = (
    ReferenceUnit("day", "day", "days", 24 * 3600, "of nonstop calls"),
    ReferenceUnit("work_week", "40-hour work week", "40-hour work weeks", 40 * 3600, "of talking"),
    ReferenceUnit("film", "2-hour film", "2-hour films", 2 * 3600, "back to back"),
)


class Comparison(BaseModel):
    unit: str
    value: float  # rounded to one decimal
    exact_ratio: float  # unrounded, for tests and audits
    label: str  # e.g. "6.5 days"
    phrase: str  # e.g. "of nonstop calls"


def duration_comparison(seconds: int) -> Comparison | None:
    """The first reference unit giving a value in [1, 100], or ``None`` if none does."""
    if seconds <= 0:
        return None
    for unit in REFERENCE_UNITS:
        ratio = seconds / unit.seconds
        if 1 <= ratio <= 100:
            value = round(ratio, 1)
            name = unit.singular if value == 1 else unit.plural
            return Comparison(
                unit=unit.id,
                value=value,
                exact_ratio=ratio,
                label=f"{value:g} {name}",
                phrase=unit.phrase,
            )
    return None
