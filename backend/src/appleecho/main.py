"""FastAPI application factory.

Middleware, outermost first (Starlette runs the last added outermost):

1. ``TrustedHostMiddleware``: only ``Host: 127.0.0.1`` or ``localhost`` (DNS rebinding).
2. ``RequestGuard``: Origin allowlist, cross-site refusal, per-launch Bearer token, JSON-only
   state changes, security headers (docs/SECURITY.md).
3. ``SafeErrors``: any unexpected exception becomes a sanitized 500 with an incident id.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from starlette.middleware.trustedhost import TrustedHostMiddleware

from appleecho import __version__
from appleecho.api import data, dataset, health, privacy, wrapped
from appleecho.api.errors import install_error_handlers
from appleecho.config import TRUSTED_HOST_HEADERS, Settings
from appleecho.diagnostics import install_log_redaction
from appleecho.privacy import ensure_not_protected
from appleecho.security import RequestGuard, SafeErrors, SessionToken, publish_token, withdraw_token
from appleecho.service import DataService


def create_app(
    settings: Settings | None = None,
    *,
    session: SessionToken | None = None,
    data_service: DataService | None = None,
) -> FastAPI:
    settings = settings or Settings.from_env()
    # Fail fast: the configured dataset must be AppleEcho's own store, never an Apple database.
    ensure_not_protected(settings.dataset_path)
    token = session or SessionToken.generate()  # a new token for every launch
    install_log_redaction(lambda: (token.value,))

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        if settings.runtime_dir is not None:
            publish_token(token, settings.runtime_dir, port=settings.port)
        try:
            yield
        finally:
            if settings.runtime_dir is not None:
                withdraw_token(token, settings.runtime_dir)

    app = FastAPI(
        title="AppleEcho local API",
        version=__version__,
        # FastAPI's interactive docs pages load their assets from a public CDN, so they stay off.
        # The OpenAPI schema itself is served locally (and needs the session token).
        docs_url=None,
        redoc_url=None,
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.state.session = token
    app.state.data_service = data_service or DataService(settings)
    install_error_handlers(app)

    app.add_middleware(SafeErrors)
    app.add_middleware(
        RequestGuard,
        token=lambda: app.state.session,
        allowed_origins=lambda: settings.allowed_origins,
    )
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=list(TRUSTED_HOST_HEADERS))

    app.include_router(health.router, prefix="/api")
    app.include_router(dataset.router, prefix="/api")
    app.include_router(wrapped.router, prefix="/api")
    app.include_router(data.router, prefix="/api")
    app.include_router(privacy.router, prefix="/api")
    return app
