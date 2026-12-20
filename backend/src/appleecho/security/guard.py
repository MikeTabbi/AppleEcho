"""One ASGI gate in front of every route: origin, fetch metadata, token, and safe failures.

Order of checks for an HTTP request:

1. ``Origin`` (when present) must be one of the allowed UI origins. No CORS headers are ever
   sent, so a browser never lets another site read a response, and a disallowed origin is
   refused before any route runs (this also stops state-changing "simple" requests).
2. ``Sec-Fetch-Site: cross-site`` is refused (defence in depth for browsers that omit Origin).
3. Everything under ``/api`` except ``PUBLIC_PATHS`` needs ``Authorization: Bearer <token>``.
   Missing, malformed, wrong and previous-launch tokens get the same 401 response.
4. State-changing methods must send ``Content-Type: application/json``.

``TrustedHostMiddleware`` runs before this gate (DNS rebinding). ``SafeErrors`` runs after it and
turns any unexpected exception into a sanitized 500 without re-raising, so uvicorn never logs an
exception message.
"""

import json
import logging
import secrets
from collections.abc import Awaitable, Callable, Iterable, MutableMapping
from typing import Any

from appleecho.diagnostics import safe_traceback
from appleecho.security.session import SessionToken

Scope = MutableMapping[str, Any]
Message = MutableMapping[str, Any]
Receive = Callable[[], Awaitable[Message]]
Send = Callable[[Message], Awaitable[None]]
ASGIApp = Callable[[Scope, Receive, Send], Awaitable[None]]

#: Routes that answer without a token. Each must be free of personal data (docs/SECURITY.md).
PUBLIC_PATHS = frozenset({"/api/health"})
SAFE_METHODS = frozenset({"GET", "HEAD"})

SECURITY_HEADERS: tuple[tuple[bytes, bytes], ...] = (
    (b"cache-control", b"no-store"),
    (b"x-content-type-options", b"nosniff"),
    (b"referrer-policy", b"no-referrer"),
    (b"cross-origin-resource-policy", b"same-origin"),
    (b"x-frame-options", b"DENY"),
)

log = logging.getLogger("appleecho.security")


def _headers(scope: Scope) -> dict[str, str]:
    # Header names are lower-case in ASGI. A repeated header keeps its first value.
    out: dict[str, str] = {}
    for raw_name, raw_value in scope.get("headers", []):
        out.setdefault(raw_name.decode("latin-1"), raw_value.decode("latin-1"))
    return out


async def _reply(
    send: Send, status: int, code: str, detail: str, extra: Iterable[tuple[bytes, bytes]] = ()
) -> None:
    body = json.dumps({"detail": detail, "code": code}).encode()
    headers = [
        (b"content-type", b"application/json"),
        (b"content-length", str(len(body)).encode()),
        *SECURITY_HEADERS,
        *extra,
    ]
    await send({"type": "http.response.start", "status": status, "headers": headers})
    await send({"type": "http.response.body", "body": body})


def bearer(header: str | None) -> str | None:
    """The token from ``Authorization: Bearer <token>``, or ``None``."""
    if not header:
        return None
    scheme, _, value = header.partition(" ")
    if scheme.lower() != "bearer" or not value.strip():
        return None
    return value.strip()


class RequestGuard:
    def __init__(
        self,
        app: ASGIApp,
        *,
        token: Callable[[], SessionToken],
        allowed_origins: Callable[[], frozenset[str]],
    ) -> None:
        self.app = app
        self._token = token
        self._origins = allowed_origins

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        headers = _headers(scope)
        method = scope["method"].upper()
        path = scope["path"]

        origin = headers.get("origin")
        if origin is not None and origin not in self._origins():
            log.warning("Refused a request from a disallowed origin.")
            await _reply(send, 403, "origin_rejected", "Origin not allowed.")
            return
        if headers.get("sec-fetch-site") == "cross-site":
            log.warning("Refused a cross-site request.")
            await _reply(send, 403, "cross_site_rejected", "Cross-site requests are not allowed.")
            return

        if path.startswith("/api") and path not in PUBLIC_PATHS:
            if not self._token().matches(bearer(headers.get("authorization"))):
                await _reply(
                    send,
                    401,
                    "auth_required",
                    "Authentication required.",
                    [(b"www-authenticate", b'Bearer realm="appleecho"')],
                )
                return
            if method not in SAFE_METHODS:
                content_type = headers.get("content-type", "").split(";")[0].strip().lower()
                if content_type != "application/json":
                    await _reply(send, 415, "json_required", "State changes must be sent as JSON.")
                    return

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                names = {name.lower() for name, _ in message.get("headers", [])}
                message["headers"] = [
                    *message.get("headers", []),
                    *(h for h in SECURITY_HEADERS if h[0] not in names),
                ]
            await send(message)

        await self.app(scope, receive, send_with_headers)


class SafeErrors:
    """Catch anything a route raised and answer with a sanitized 500 and an incident id.

    Starlette's own error middleware re-raises after responding, which hands the exception (and
    its message) to the server's logger. This middleware sits inside it and does not re-raise.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        started = False

        async def tracking_send(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        try:
            await self.app(scope, receive, tracking_send)
        except Exception as exc:
            incident = secrets.token_hex(4)
            log.error("Unhandled error, incident %s\n%s", incident, safe_traceback(exc))
            if not started:
                await _reply(
                    send,
                    500,
                    "internal_error",
                    f"Something went wrong inside AppleEcho (incident {incident}).",
                )
