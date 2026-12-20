"""Last-line redaction for free text, and tracebacks without exception messages.

Exception messages are where private values leak: ``KeyError('Jordan Rivera')``, a SQLite error
quoting a value, a path under someone's home folder. ``safe_traceback`` keeps only the exception
type and the code locations (file, line, function), which is what debugging needs.
"""

import re
import traceback
from collections.abc import Iterable

REDACTED = "[redacted]"

_PATTERNS: tuple[re.Pattern[str], ...] = (
    # Bearer credentials in any header dump.
    re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._~+/=-]+"),
    # Email addresses.
    re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"),
    # Phone numbers: optional +, then 7 or more digits with common separators.
    re.compile(r"(?<![\w])\+?\d[\d\s().-]{5,}\d(?![\w])"),
    # Home-folder paths reveal the account name.
    re.compile(r"/Users/[^/\s'\"]+"),
)


def redact_text(text: str, secrets: Iterable[str] = ()) -> str:
    """Replace known secrets and identifier-shaped substrings with ``[redacted]``."""
    for secret in secrets:
        if secret:
            text = text.replace(secret, REDACTED)
    for pattern in _PATTERNS:
        text = pattern.sub(REDACTED, text)
    return text


def safe_traceback(exc: BaseException) -> str:
    """The exception type and its frames, without the message or any local values."""
    frames = traceback.extract_tb(exc.__traceback__)
    lines = [f"{type(exc).__module__}.{type(exc).__qualname__} (message withheld)"]
    lines += [f'  File "{f.filename}", line {f.lineno}, in {f.name}' for f in frames]
    return redact_text("\n".join(lines))
