from fastapi import APIRouter, HTTPException, Request

from appleecho.privacy import ensure_not_protected
from appleecho.store import open_store
from appleecho.store.dataset_info import DatasetInfo, read_dataset_info

router = APIRouter(tags=["dataset"])


@router.get(
    "/dataset",
    responses={503: {"description": "No dataset has been generated or imported yet."}},
)
def get_dataset(request: Request) -> DatasetInfo:
    """Describe the active dataset: where it came from and what it covers.

    Clients must display this provenance. Synthetic numbers are never presented as real ones.
    """
    path = request.app.state.settings.dataset_path
    ensure_not_protected(path)  # checked before the file is touched, even by is_file()
    if not path.is_file():
        raise HTTPException(
            status_code=503,
            detail="No dataset found. Run `make synth` to generate the synthetic dataset.",
        )
    with open_store(path, read_only=True) as conn:
        return read_dataset_info(conn)
