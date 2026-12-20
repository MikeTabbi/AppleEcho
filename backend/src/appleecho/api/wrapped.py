from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Path, Request

from appleecho.api.deps import require_records, service
from appleecho.api.errors import ApiProblem
from appleecho.metrics import WrappedInput, YearNotFoundError, compute_wrapped
from appleecho.metrics.coverage import SourceInput
from appleecho.metrics.wrapped import AnalysisScope, dataset_timezone
from appleecho.providers import ProviderError

router = APIRouter(tags=["wrapped"])


@router.get(
    "/wrapped/{year}",
    responses={
        404: {"description": "The dataset has no events in that year."},
        409: {"description": "The active mode has no readable records."},
        503: {"description": "No dataset has been generated or imported yet."},
    },
)
def get_wrapped(request: Request, year: int = Path(ge=1970, le=2100)) -> WrappedInput:
    """Every metric the Wrapped story needs for one calendar year, with provenance and coverage.

    Values are computed from the active provider's records by the tested functions in
    ``appleecho.metrics`` and cached under the data generation. Nothing is estimated: a metric
    that cannot be computed is null, and ``coverage.unavailable`` says why.
    """
    svc = service(request)
    active = require_records(svc.active())
    assert active.provider is not None  # noqa: S101 - narrowed by require_records
    key = (active.generation, year)
    cached = svc.cached(key)
    if isinstance(cached, WrappedInput):
        return cached
    try:
        with active.provider.open_records() as conn:
            tz = ZoneInfo(dataset_timezone(conn))
            scope = AnalysisScope(
                categories=active.usable,
                rules=active.contact_rules,  # type: ignore[arg-type]
                completeness=active.completeness,
                mode=active.mode,
                generation=active.generation,
                sources=tuple(
                    SourceInput(
                        category=s.category,
                        status=s.status,
                        reason=s.reason,
                        permission=s.permission,
                        completeness=s.completeness,
                    )
                    for s in active.sources
                ),
                today=datetime.fromtimestamp(svc.clock().timestamp(), tz).date(),
            )
            result = compute_wrapped(conn, year, scope)
    except YearNotFoundError:
        raise ApiProblem(404, "year_not_found", f"No events in {year}.") from None
    except ProviderError as exc:
        raise ApiProblem(409, exc.code, "The active dataset could not be opened.") from None
    svc.remember(key, result)
    return result
