"""Keep AppleEcho away from Apple's private databases until access is explicitly authorized.

Policy (docs/PRIVACY.md): until the project owner authorizes Phase 3 data access, no AppleEcho
code path may open, copy or write these locations. Phase 3 will add an explicit, user-granted
authorization flow for read-only snapshots; until then this guard refuses unconditionally.

The check is lexical first, so a refused path is never touched on disk. Only paths that pass the
lexical check are resolved through symlinks, which catches a link that points into a protected
location. Comparisons are case- and Unicode-normalization-insensitive, like APFS.
"""

import os
import unicodedata
from collections.abc import Iterable
from pathlib import Path

#: Apple data locations AppleEcho must never touch without explicit authorization.
PROTECTED_LOCATIONS: tuple[Path, ...] = (
    Path("~/Library/Messages"),
    Path("~/Library/Application Support/CallHistoryDB"),
    Path("~/Library/Application Support/AddressBook"),
)


class ProtectedPathError(PermissionError):
    """Raised when code tries to use a protected Apple data location."""


def _lexical(path: str | os.PathLike[str]) -> str:
    return os.path.normpath(os.path.abspath(os.path.expanduser(os.fspath(path))))


def _comparable(path: str) -> str:
    return unicodedata.normalize("NFC", path).casefold()


def _within(path: str, root: str) -> bool:
    return path == root or path.startswith(root.rstrip(os.sep) + os.sep)


def is_protected(
    path: str | os.PathLike[str],
    protected: Iterable[str | os.PathLike[str]] | None = None,
) -> bool:
    """Whether ``path`` is inside a protected location (default: ``PROTECTED_LOCATIONS``)."""
    roots = [_lexical(root) for root in (PROTECTED_LOCATIONS if protected is None else protected)]
    candidate = _lexical(path)
    if any(_within(_comparable(candidate), _comparable(root)) for root in roots):
        return True
    # Lexically safe. Resolve symlinks to catch links that lead into a protected location.
    resolved = _comparable(os.path.realpath(candidate))
    resolved_roots = {
        _comparable(form) for root in roots for form in (root, os.path.realpath(root))
    }
    return any(_within(resolved, root) for root in resolved_roots)


def ensure_not_protected(
    path: str | os.PathLike[str],
    protected: Iterable[str | os.PathLike[str]] | None = None,
) -> None:
    if is_protected(path, protected):
        raise ProtectedPathError(
            f"Refusing to use {os.fspath(path)!r}: it is inside a protected Apple data location. "
            "Access requires the project owner's explicit authorization (docs/PRIVACY.md)."
        )
