"""The per-launch session token and how the UI server receives it.

Every launch of the API creates a fresh 256-bit token with ``secrets``. It lives in memory, is
compared in constant time, never appears in a URL, a log line or an error, and dies with the
process: a token from an earlier launch is simply a wrong token.

Development bootstrap (docs/SECURITY.md, "Bootstrap"): the API publishes the token to a file in a
private runtime folder (folder 0700, file 0600, owned by the current user). The Vite dev and
preview servers read that file and place the token in the HTML document they serve to a
top-level navigation. The UI keeps it in memory. A packaged app (Phase 8) hands the token to its
webview over native IPC instead, with no file and no HTTP discovery.
"""

import contextlib
import json
import os
import secrets
import stat
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from appleecho.privacy import ensure_not_protected

TOKEN_BYTES = 32  # 256 bits
TOKEN_FILE = "session.json"  # noqa: S105 - a file name, not a credential


class RuntimeDirError(PermissionError):
    """The runtime folder is not private to this user, so the token is not published there."""


@dataclass(frozen=True, slots=True)
class SessionToken:
    value: str

    @classmethod
    def generate(cls) -> SessionToken:
        return cls(secrets.token_urlsafe(TOKEN_BYTES))

    def matches(self, presented: str | None) -> bool:
        """Constant-time comparison. ``None`` and empty strings never match."""
        if not presented:
            return False
        return secrets.compare_digest(presented.encode(), self.value.encode())

    def __repr__(self) -> str:  # never print the value, even by accident
        return "SessionToken(<redacted>)"

    __str__ = __repr__


def _private_dir(path: Path) -> Path:
    """Create ``path`` with mode 0700, or check that an existing one is private to this user."""
    ensure_not_protected(path)
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    info = path.lstat()
    if stat.S_ISLNK(info.st_mode) or not stat.S_ISDIR(info.st_mode):
        raise RuntimeDirError("The runtime folder must be a real directory, not a link.")
    if info.st_uid != os.getuid():
        raise RuntimeDirError("The runtime folder belongs to another user.")
    if stat.S_IMODE(info.st_mode) & 0o077:
        path.chmod(0o700)
    return path


def publish_token(token: SessionToken, runtime_dir: Path, *, port: int) -> Path:
    """Atomically write the token file (0600) for the UI server. Returns its path."""
    folder = _private_dir(runtime_dir)
    target = folder / TOKEN_FILE
    partial = folder / f".{TOKEN_FILE}.{secrets.token_hex(6)}.partial"
    payload = {
        "token": token.value,
        "pid": os.getpid(),
        "port": port,
        "created_utc": datetime.now(UTC).isoformat(timespec="seconds"),
    }
    fd = os.open(partial, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(payload, handle)
        os.replace(partial, target)
    except BaseException:
        with contextlib.suppress(FileNotFoundError):
            partial.unlink()
        raise
    return target


def withdraw_token(token: SessionToken, runtime_dir: Path) -> None:
    """Delete the token file at shutdown, but only if it is still ours (not a newer launch's)."""
    target = runtime_dir / TOKEN_FILE
    try:
        current = json.loads(target.read_text(encoding="utf-8")).get("token")
    except OSError, ValueError:
        return
    if isinstance(current, str) and token.matches(current):
        with contextlib.suppress(FileNotFoundError):
            target.unlink()
