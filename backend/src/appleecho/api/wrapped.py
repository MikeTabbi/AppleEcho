from fastapi import APIRouter, HTTPException, Path, Request

from appleecho.metrics import WrappedInput, YearNotFoundError, compute_wrapped
from appleecho.privacy import ensure_not_protected
from appleecho.store import open_store

router = APIRouter(tags=["wrapped"])


@router.get(
    "/wrapped/{year}",
    responses={
        404: {"description": "The dataset has no events in that year."},
        503: {"description": "No dataset has been generated or imported yet."},
    },
)
def get_wrapped(request: Request, year: int = Path(ge=1970, le=2100)) -> WrappedInput:
    """Every metric the Wrapped story needs for one calendar year, with provenance and coverage.

    Values are computed on request from the local store by the tested functions in
    ``appleecho.metrics``. Nothing is estimated: a metric that cannot be computed is null.
    """
    path = request.app.state.settings.dataset_path
    ensure_not_protected(path)
    if not path.is_file():
        raise HTTPException(
            status_code=503,
            detail="No dataset found. Run `make synth` to generate the synthetic dataset.",
        )
    with open_store(path, read_only=True) as conn:
        try:
            return compute_wrapped(conn, year)
        except YearNotFoundError:
            raise HTTPException(status_code=404, detail=f"No events in {year}.") from None
