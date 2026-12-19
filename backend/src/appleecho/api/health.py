from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel

from appleecho import __version__

router = APIRouter(tags=["system"])


class HealthResponse(BaseModel):
    status: Literal["ok"]
    version: str


@router.get("/health")
def get_health() -> HealthResponse:
    return HealthResponse(status="ok", version=__version__)
