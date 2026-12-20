"""Load and save ``PersistedState`` safely.

The file lives in a private folder (0700) with mode 0600 and is replaced atomically. An unreadable
or invalid file never grants anything: AppleEcho starts from the safe defaults (synthetic mode, no
consent) and reports ``load_error`` so the UI can say so.
"""

import contextlib
import json
import logging
import os
import secrets
import stat
from pathlib import Path

from pydantic import ValidationError

from appleecho.consent.model import PersistedState
from appleecho.privacy import ensure_not_protected

STATE_FILE = "state.json"
log = logging.getLogger("appleecho.consent")


class StateStore:
    def __init__(self, folder: Path | None) -> None:
        self.folder = folder
        self.load_error: str | None = None

    @property
    def path(self) -> Path | None:
        return self.folder / STATE_FILE if self.folder else None

    def load(self) -> PersistedState:
        path = self.path
        if path is None or not path.exists():
            return PersistedState()
        ensure_not_protected(path)
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            return PersistedState.model_validate(data).normalized()
        except OSError, ValueError, ValidationError:
            # Fail closed. The message is fixed: the file's content is never logged.
            self.load_error = "state_unreadable"
            log.warning("Saved settings could not be read; starting from safe defaults.")
            return PersistedState()

    def save(self, state: PersistedState) -> None:
        if self.folder is None:
            return
        ensure_not_protected(self.folder)
        self.folder.mkdir(mode=0o700, parents=True, exist_ok=True)
        info = self.folder.lstat()
        if stat.S_ISLNK(info.st_mode) or info.st_uid != os.getuid():
            raise PermissionError("The state folder must be a real directory owned by this user.")
        if stat.S_IMODE(info.st_mode) & 0o077:
            self.folder.chmod(0o700)
        partial = self.folder / f".{STATE_FILE}.{secrets.token_hex(6)}.partial"
        fd = os.open(partial, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                handle.write(state.model_dump_json(indent=2))
            os.replace(partial, self.folder / STATE_FILE)
        except BaseException:
            with contextlib.suppress(FileNotFoundError):
                partial.unlink()
            raise
        self.load_error = None
