"""Communication archetypes: playful labels chosen by transparent counting rules.

The rules and thresholds are the drafts in docs/WRAPPED_STORYBOARD.md ("Communication archetypes").
They are not a psychological assessment, and the client says so on screen.

Choosing one: strength = observed ÷ threshold (a ceiling rule such as The Minimalist inverts it).
Archetypes with strength ≥ 1 are eligible; the highest strength wins; ties go to table order. An
archetype whose input needs message text is not computed unless text analytics is enabled.
"""

from dataclasses import dataclass
from typing import Literal

from pydantic import BaseModel

ArchetypeId = Literal[
    "night_owl",
    "storyteller",
    "facetimer",
    "social_butterfly",
    "minimalist",
    "loyalist",
    "comedian",
    "double_texter",
]

Status = Literal["eligible", "below_threshold", "needs_text_consent", "missing_metric"]


@dataclass(frozen=True, slots=True)
class ArchetypeRule:
    id: ArchetypeId
    name: str
    metric: str  # metric id in METRIC_DEFINITIONS.md
    threshold: float
    unit: Literal["share", "hours", "people", "characters"]
    ceiling: bool  # True: the value must be at most the threshold
    needs_text: bool
    rule: str  # the rule in words, shown on screen


#: Table order is the tie-break order.
RULES: tuple[ArchetypeRule, ...] = (
    ArchetypeRule("night_owl", "The Night Owl", "activity.night_share", 0.30, "share", False, False,
                  "At least 30% of the messages you sent went out between 10 pm and 5 am."),
    ArchetypeRule("storyteller", "The Storyteller", "text.median_sent_length", 120, "characters",
                  False, True, "Your typical sent message is at least 120 characters long."),
    ArchetypeRule("facetimer", "The FaceTimer", "facetime.total_hours", 104, "hours", False, False,
                  "At least 104 hours on answered FaceTime calls: two hours a week."),
    ArchetypeRule("social_butterfly", "The Social Butterfly", "contacts.two_way_count", 30,
                  "people", False, False,
                  "Two-way conversations with at least 30 different people."),
    ArchetypeRule("minimalist", "The Minimalist", "text.median_sent_length", 20, "characters",
                  True, True, "Your typical sent message is 20 characters or fewer."),
    ArchetypeRule("loyalist", "The Loyalist", "contacts.top3_share", 0.60, "share", False, False,
                  "Your top three people account for at least 60% of your one-to-one messages."),
    ArchetypeRule("comedian", "The Comedian", "text.laughter_share", 0.08, "share", False, True,
                  "At least 8% of the messages you sent contain laughter."),
    ArchetypeRule("double_texter", "The Double Texter", "messages.double_text_share", 0.20,
                  "share", False, False,
                  "At least 20% of your turns include a follow-up before any reply."),
)  # fmt: skip


class ArchetypeCandidate(BaseModel):
    id: ArchetypeId
    name: str
    metric: str
    rule: str
    unit: str
    threshold: float
    ceiling: bool
    status: Status
    value: float | None = None
    strength: float | None = None


class ArchetypeResult(BaseModel):
    """The winner (``None`` when no archetype clears its threshold) and every candidate checked."""

    winner: ArchetypeId | None
    candidates: list[ArchetypeCandidate]


def choose_archetype(values: dict[str, float | None], *, text_enabled: bool) -> ArchetypeResult:
    """Apply the rules to metric values keyed by metric id. Pure, so it is easy to test."""
    candidates: list[ArchetypeCandidate] = []
    for rule in RULES:
        base = {
            "id": rule.id,
            "name": rule.name,
            "metric": rule.metric,
            "rule": rule.rule,
            "unit": rule.unit,
            "threshold": rule.threshold,
            "ceiling": rule.ceiling,
        }
        if rule.needs_text and not text_enabled:
            candidates.append(ArchetypeCandidate(**base, status="needs_text_consent"))
            continue
        value = values.get(rule.metric)
        if value is None:
            candidates.append(ArchetypeCandidate(**base, status="missing_metric"))
            continue
        if rule.ceiling:
            strength = rule.threshold / value if value > 0 else float("inf")
        else:
            strength = value / rule.threshold
        status: Status = "eligible" if strength >= 1 else "below_threshold"
        candidates.append(
            ArchetypeCandidate(**base, status=status, value=value, strength=round(strength, 4))
        )

    winner: ArchetypeId | None = None
    best = 0.0
    for candidate in candidates:  # strict ">" keeps the earlier rule on a tie
        if (
            candidate.status == "eligible"
            and candidate.strength is not None
            and candidate.strength > best
        ):
            winner, best = candidate.id, candidate.strength
    return ArchetypeResult(winner=winner, candidates=candidates)
