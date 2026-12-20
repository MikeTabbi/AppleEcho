"""Data mode, source status, consent and simulation (docs/DATA_ACCESS.md).

Every change here invalidates cached results, because the data generation changes with it.
Nothing in this module requests or checks a real macOS permission: in Phase 2.5 permissions are
simulated, and every response says so (``simulate_permissions``).
"""

from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict

from appleecho.api.deps import service
from appleecho.api.errors import ApiProblem
from appleecho.consent import (
    EXPLANATION_VERSION,
    EXPLANATIONS,
    CategoryConsent,
    PersistedState,
    SimulatedCondition,
    SourceExplanation,
    SyntheticPreview,
)
from appleecho.providers import REAL_DATA_EXTRACTION_ENABLED, DataCategory, DataMode
from appleecho.service import DataService, SourceState

router = APIRouter(prefix="/data", tags=["data"])


class DataStatus(BaseModel):
    mode: DataMode
    generation: str
    records_available: bool
    blocked_reason: str | None
    real_data_extraction_enabled: bool
    simulate_permissions: bool
    onboarding_completed: bool
    state_load_error: str | None
    explanation_version: int
    sources: list[SourceState]
    consent: dict[DataCategory, CategoryConsent]
    simulated_conditions: dict[DataCategory, SimulatedCondition] | None
    synthetic_preview: SyntheticPreview


def _status(svc: DataService) -> DataStatus:
    active = svc.active()
    state = svc.state
    return DataStatus(
        mode=active.mode,
        generation=active.generation,
        records_available=active.provider is not None,
        blocked_reason=active.blocked_reason,
        real_data_extraction_enabled=REAL_DATA_EXTRACTION_ENABLED,
        simulate_permissions=svc.settings.simulate_permissions,
        onboarding_completed=state.onboarding_completed,
        state_load_error=svc.store.load_error,
        explanation_version=EXPLANATION_VERSION,
        sources=list(active.sources),
        consent=state.consent,
        simulated_conditions=state.simulated_conditions
        if svc.settings.simulate_permissions
        else None,
        synthetic_preview=state.synthetic_preview,
    )


@router.get("/status")
def get_status(request: Request) -> DataStatus:
    """The active mode, every source's state, consent, and the data generation."""
    return _status(service(request))


@router.get("/sources")
def get_sources() -> list[SourceExplanation]:
    """What each source would give AppleEcho access to, and why (shown before consent)."""
    return list(EXPLANATIONS.values())


class ModeChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: DataMode


@router.put("/mode")
def put_mode(request: Request, body: ModeChange) -> DataStatus:
    """Switch between synthetic and real mode. Real mode never falls back to synthetic data."""
    svc = service(request)

    def change(state: PersistedState) -> PersistedState:
        state.mode = body.mode
        return state

    svc.update(change)
    return _status(svc)


class ConsentChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enabled: bool
    #: Enabling needs both: the user saw this version of the explanation and confirmed it.
    acknowledged: bool = False
    explanation_version: int | None = None


@router.put("/consent/{category}")
def put_consent(request: Request, category: DataCategory, body: ConsentChange) -> DataStatus:
    """Give or withdraw application-level consent for one source.

    Consent here never grants an operating-system permission, and withdrawing it never revokes
    one: those are managed in System Settings.
    """
    svc = service(request)
    if body.enabled:
        if not body.acknowledged or body.explanation_version != EXPLANATION_VERSION:
            raise ApiProblem(
                409,
                "explanation_not_acknowledged",
                "Read and confirm the current explanation before enabling this source.",
            )
        if (
            category is DataCategory.MESSAGE_CONTENT
            and not svc.state.consent[DataCategory.MESSAGES].enabled
        ):
            raise ApiProblem(
                409, "requires_messages", "Message-content analytics needs Messages enabled first."
            )

    def change(state: PersistedState) -> PersistedState:
        if body.enabled:
            state.consent[category] = CategoryConsent(
                enabled=True,
                granted_utc=datetime.now(UTC).isoformat(timespec="seconds"),
                explanation_version=EXPLANATION_VERSION,
            )
        else:
            state.consent[category] = CategoryConsent()
            if category is DataCategory.MESSAGES:  # content analytics depends on Messages
                state.consent[DataCategory.MESSAGE_CONTENT] = CategoryConsent()
        return state

    svc.update(change)
    return _status(svc)


@router.post("/consent/revoke-all")
def revoke_all(request: Request) -> DataStatus:
    """Withdraw consent for every source and return to synthetic mode."""
    svc = service(request)

    def change(state: PersistedState) -> PersistedState:
        state.consent = {c: CategoryConsent() for c in DataCategory}
        state.mode = DataMode.SYNTHETIC
        return state

    svc.update(change)
    return _status(svc)


class ConditionChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    condition: SimulatedCondition


@router.put("/simulation/{category}")
def put_simulated_condition(
    request: Request, category: DataCategory, body: ConditionChange
) -> DataStatus:
    """Simulate what macOS would report for a source. No real permission is requested."""
    svc = service(request)
    if not svc.settings.simulate_permissions:
        raise ApiProblem(403, "simulation_disabled", "Permission simulation is turned off.")

    def change(state: PersistedState) -> PersistedState:
        state.simulated_conditions[category] = body.condition
        return state

    svc.update(change)
    return _status(svc)


@router.put("/synthetic-preview")
def put_synthetic_preview(request: Request, body: SyntheticPreview) -> DataStatus:
    """Preview missing sources on synthetic data (developer simulation)."""
    svc = service(request)

    def change(state: PersistedState) -> PersistedState:
        state.synthetic_preview = SyntheticPreview(
            disabled=sorted(set(body.disabled)), text_analytics=body.text_analytics
        )
        return state

    svc.update(change)
    return _status(svc)


class OnboardingChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    completed: bool


@router.put("/onboarding")
def put_onboarding(request: Request, body: OnboardingChange) -> DataStatus:
    svc = service(request)

    def change(state: PersistedState) -> PersistedState:
        state.onboarding_completed = body.completed
        return state

    svc.update(change)
    return _status(svc)


class ClearResult(BaseModel):
    cleared: dict[str, int]
    status: DataStatus


class ClearRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    scope: Literal["generated"] = "generated"


@router.post("/clear")
def clear_generated(request: Request, body: ClearRequest) -> ClearResult:
    """Delete data AppleEcho generated: cached results now; imported stores from Phase 4.

    Never touches Apple's databases, the synthetic dataset or saved choices.
    """
    svc = service(request)
    cleared = svc.clear_cache()
    return ClearResult(cleared={"cached_results": cleared}, status=_status(svc))
