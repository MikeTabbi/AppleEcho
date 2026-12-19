"""FastAPI application factory."""

from fastapi import FastAPI
from starlette.middleware.trustedhost import TrustedHostMiddleware

from appleecho import __version__
from appleecho.api import dataset, health, wrapped
from appleecho.config import TRUSTED_HOST_HEADERS, Settings
from appleecho.privacy import ensure_not_protected


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    # Fail fast: the configured dataset must be AppleEcho's own store, never an Apple database.
    ensure_not_protected(settings.dataset_path)

    app = FastAPI(
        title="AppleEcho local API",
        version=__version__,
        # FastAPI's interactive docs pages load their assets from a public CDN, so they stay off.
        # The OpenAPI schema itself is served locally.
        docs_url=None,
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )
    app.state.settings = settings
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=list(TRUSTED_HOST_HEADERS))
    app.include_router(health.router, prefix="/api")
    app.include_router(dataset.router, prefix="/api")
    app.include_router(wrapped.router, prefix="/api")
    return app
