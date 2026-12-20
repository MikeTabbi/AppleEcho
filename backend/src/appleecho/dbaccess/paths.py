"""Path validation for databases AppleEcho did not create.

In Phase 2.5 the protected-path guard refuses Apple's data locations unconditionally, and this
module does not change that. Phase 3 will pass ``allowed_roots`` built from an explicit, recorded
authorization (docs/DATABASE_ACCESS.md, "Authorized paths in Phase 3"). It will not weaken the
guard for everything else.
"""

import os
import stat
from collections.abc import Sequence
from pathlib import Path

from appleecho.dbaccess.errors import DatabaseMissingError, DatabaseUnreadableError, UnsafePathError
from appleecho.privacy import ProtectedPathError, ensure_not_protected


def _within(path: str, root: str) -> bool:
    return path == root or path.startswith(root.rstrip(os.sep) + os.sep)


def validate_source_path(
    path: str | os.PathLike[str],
    *,
    label: str,
    allowed_roots: Sequence[str | os.PathLike[str]] | None = None,
) -> Path:
    """Return the resolved path of a readable regular file, or raise a structured error.

    Checks, in order: no NUL bytes; an absolute path; the protected-path guard (lexically, then
    after resolving links); containment in ``allowed_roots`` after resolving links (so ``..`` or
    a symlink cannot escape); existence; a regular file; readable by this user.
    """
    raw = os.fspath(path)
    if "\x00" in raw:
        raise UnsafePathError(label, detail_code="nul_byte")
    if not os.path.isabs(raw):
        raise UnsafePathError(label, detail_code="not_absolute")
    try:
        ensure_not_protected(raw)
    except ProtectedPathError:
        raise UnsafePathError(label, detail_code="protected_location") from None
    resolved = os.path.realpath(raw)
    if allowed_roots is not None:
        roots = [os.path.realpath(os.fspath(r)) for r in allowed_roots]
        if not any(_within(resolved, root) for root in roots):
            raise UnsafePathError(label, detail_code="outside_allowed_roots")
    try:
        info = os.stat(resolved)
    except FileNotFoundError:
        raise DatabaseMissingError(label) from None
    except PermissionError:
        raise DatabaseUnreadableError(label) from None
    if not stat.S_ISREG(info.st_mode):
        raise UnsafePathError(label, detail_code="not_a_regular_file")
    if not os.access(resolved, os.R_OK):
        raise DatabaseUnreadableError(label)
    return Path(resolved)


def file_state(path: Path) -> tuple[tuple[str, int, int] | None, ...]:
    """(name, size, mtime_ns) of a database and its -wal and -shm companions, or None if absent.

    Used to show that AppleEcho's reads left a source untouched. It reads no contents.
    """
    out: list[tuple[str, int, int] | None] = []
    for suffix in ("", "-wal", "-shm"):
        candidate = Path(f"{path}{suffix}")
        try:
            info = candidate.stat()
        except FileNotFoundError:
            out.append(None)
            continue
        out.append((suffix or "db", info.st_size, info.st_mtime_ns))
    return tuple(out)
