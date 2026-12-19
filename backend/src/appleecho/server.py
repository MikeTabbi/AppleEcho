"""Development server entry point: ``python -m appleecho.server``.

The server only ever binds to the loopback interface. AppleEcho's API will serve private
communication analytics, so exposing it to the local network is refused outright.
"""

import uvicorn

from appleecho.config import LOOPBACK_BIND_HOSTS, Settings


class NonLoopbackHostError(ValueError):
    """Raised when asked to bind the API to a non-loopback interface."""


def ensure_loopback(host: str) -> str:
    """Return ``host`` if it is a loopback interface, otherwise raise ``NonLoopbackHostError``."""
    if host not in LOOPBACK_BIND_HOSTS:
        allowed = ", ".join(sorted(LOOPBACK_BIND_HOSTS))
        raise NonLoopbackHostError(
            f"AppleEcho only listens on loopback ({allowed}); refusing to bind to {host!r}."
        )
    return host


def main() -> None:
    settings = Settings.from_env()
    ensure_loopback(settings.host)
    uvicorn.run(
        "appleecho.main:create_app",
        factory=True,
        host=settings.host,
        port=settings.port,
        reload=settings.reload,
        server_header=False,
    )


if __name__ == "__main__":
    main()
