"""Application-level consent and saved choices (docs/DATA_ACCESS.md, "Consent")."""

from appleecho.consent.explanations import EXPLANATION_VERSION, EXPLANATIONS, SourceExplanation
from appleecho.consent.model import (
    CategoryConsent,
    ContactRule,
    PersistedState,
    SimulatedCondition,
    SyntheticPreview,
)
from appleecho.consent.store import StateStore

__all__ = [
    "EXPLANATIONS",
    "EXPLANATION_VERSION",
    "CategoryConsent",
    "ContactRule",
    "PersistedState",
    "SimulatedCondition",
    "SourceExplanation",
    "StateStore",
    "SyntheticPreview",
]
