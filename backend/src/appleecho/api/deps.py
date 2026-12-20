"""Shared helpers for routes: the data service and the active-records check."""

from fastapi import Request

from appleecho.api.errors import ApiProblem
from appleecho.providers import DataMode
from appleecho.service import ActiveData, DataService


def service(request: Request) -> DataService:
    return request.app.state.data_service


def require_records(active: ActiveData) -> ActiveData:
    """Refuse clearly when no records may be read. Never falls back to another mode's data."""
    if active.provider is not None:
        return active
    if active.mode is DataMode.REAL:
        raise ApiProblem(
            409,
            "real_data_unavailable",
            "Real data is not available yet. Return to synthetic mode to explore AppleEcho.",
        )
    if active.blocked_reason == "no_usable_sources":
        reasons = {s.reason for s in active.sources}
        if "dataset_missing" in reasons:
            raise ApiProblem(
                503,
                "dataset_missing",
                "No dataset found. Run `make synth` to generate the synthetic dataset.",
            )
        raise ApiProblem(409, "no_usable_sources", "Every data source is turned off.")
    raise ApiProblem(409, "records_unavailable", "No records are available.")
