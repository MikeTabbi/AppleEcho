"""AppleEcho's persisted choices: data mode, per-source consent, simulation and contact rules.

Defaults are the safe ones: synthetic mode, no source consented, message content off, and every
simulated permission undetermined. Consent here is *application-level*. It is a separate thing
from macOS permissions, which this phase only simulates.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from appleecho.providers import DataCategory, DataMode

STATE_VERSION = 1

#: What a developer can simulate for a source while no real permission is ever requested.
SimulatedCondition = Literal[
    "not_determined", "granted", "denied", "source_missing", "source_error"
]

#: Contact privacy rules (docs/PRIVACY.md, "Contact privacy"). Display modes (full name, first
#: name, initials, anonymous) are a presentation choice made in the UI; these rules change what the
#: API sends.
ContactRule = Literal["hide_name", "hide_identity", "exclude_individual", "exclude_all"]


class CategoryConsent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enabled: bool = False
    granted_utc: str | None = None
    explanation_version: int | None = None


class SyntheticPreview(BaseModel):
    """Lets a developer preview missing sources on synthetic data. Labelled as a simulation."""

    model_config = ConfigDict(extra="forbid")
    disabled: list[DataCategory] = Field(default_factory=list)
    text_analytics: bool = False


def _consent_defaults() -> dict[DataCategory, CategoryConsent]:
    return {category: CategoryConsent() for category in DataCategory}


def _simulation_defaults() -> dict[DataCategory, SimulatedCondition]:
    return dict.fromkeys(DataCategory, "not_determined")


class PersistedState(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: Literal[1] = STATE_VERSION
    mode: DataMode = DataMode.SYNTHETIC
    consent: dict[DataCategory, CategoryConsent] = Field(default_factory=_consent_defaults)
    onboarding_completed: bool = False
    simulated_conditions: dict[DataCategory, SimulatedCondition] = Field(
        default_factory=_simulation_defaults
    )
    synthetic_preview: SyntheticPreview = Field(default_factory=SyntheticPreview)
    #: Per mode, so a rule for a synthetic person can never apply to a real one.
    contact_rules: dict[DataMode, dict[int, ContactRule]] = Field(default_factory=dict)

    def normalized(self) -> PersistedState:
        """Fill in any category missing from an older file with its safe default."""
        consent = {**_consent_defaults(), **self.consent}
        conditions = {**_simulation_defaults(), **self.simulated_conditions}
        return self.model_copy(update={"consent": consent, "simulated_conditions": conditions})
