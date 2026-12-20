from fastapi import APIRouter, Request

from appleecho.api.deps import require_records, service
from appleecho.api.errors import ApiProblem
from appleecho.providers import ProviderError
from appleecho.store.dataset_info import DatasetInfo, read_dataset_info

router = APIRouter(tags=["dataset"])


@router.get(
    "/dataset",
    responses={
        409: {"description": "The active mode has no readable records."},
        503: {"description": "No dataset has been generated or imported yet."},
    },
)
def get_dataset(request: Request) -> DatasetInfo:
    """Describe the active dataset: where it came from and what it covers.

    Clients must display this provenance. Synthetic numbers are never presented as real ones.
    """
    active = require_records(service(request).active())
    assert active.provider is not None  # noqa: S101 - narrowed by require_records
    try:
        with active.provider.open_records() as conn:
            return read_dataset_info(conn)
    except ProviderError as exc:
        raise ApiProblem(409, exc.code, "The active dataset could not be opened.") from None
