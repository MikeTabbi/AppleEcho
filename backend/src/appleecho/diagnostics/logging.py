"""Keep secrets and identifiers out of every log record, whoever logs it.

Two layers:

1. A **log-record factory** wraps the standard one, so every record created by any logger
   (AppleEcho's, uvicorn's, Starlette's) is redacted at birth. String arguments are redacted in
   place, keeping their shape: uvicorn's access formatter unpacks a 5-tuple of arguments. An
   attached exception is replaced by ``safe_traceback`` (type and frames, no message).
2. A **filter** on the server's loggers and handlers does the same for any record built without
   the factory (``logging.makeLogRecord``).

The session token is redacted by value. Identifier-shaped text (emails, phone numbers, home-folder
paths, Bearer credentials) is redacted by pattern.
"""

import logging
from collections.abc import Callable

from appleecho.diagnostics.redact import redact_text, safe_traceback

LOGGER_NAMES = ("", "appleecho", "uvicorn", "uvicorn.error", "uvicorn.access", "fastapi")

_secrets: Callable[[], tuple[str, ...]] = tuple
_base_factory: Callable[..., logging.LogRecord] | None = None


def _clean(value: object) -> object:
    return redact_text(value, _secrets()) if isinstance(value, str) else value


def redact_record(record: logging.LogRecord) -> logging.LogRecord:
    if getattr(record, "_appleecho_redacted", False):
        return record
    if isinstance(record.msg, str):
        record.msg = redact_text(record.msg, _secrets())
    elif record.msg is not None:
        record.msg = redact_text(str(record.msg), _secrets())
    if isinstance(record.args, tuple):
        record.args = tuple(_clean(a) for a in record.args)
    elif isinstance(record.args, dict):
        record.args = {k: _clean(v) for k, v in record.args.items()}
    if record.exc_info and record.exc_info[1] is not None:
        trace = safe_traceback(record.exc_info[1]).replace("%", "%%")
        record.msg = f"{record.msg}\n{trace}"
        record.exc_info = None
        record.exc_text = None
    record._appleecho_redacted = True  # type: ignore[attr-defined]
    return record


class RedactingFilter(logging.Filter):
    def __init__(self) -> None:
        super().__init__("appleecho.redaction")

    def filter(self, record: logging.LogRecord) -> bool:
        redact_record(record)
        return True


def install_log_redaction(secrets: Callable[[], tuple[str, ...]]) -> None:
    """Redact ``secrets()`` and identifier-shaped text from every log record from now on.

    Calling it again (a new launch with a new token) only swaps the secrets provider.
    """
    global _secrets, _base_factory
    _secrets = secrets
    if _base_factory is None:
        base = logging.getLogRecordFactory()
        _base_factory = base

        def factory(*args: object, **kwargs: object) -> logging.LogRecord:
            return redact_record(base(*args, **kwargs))

        logging.setLogRecordFactory(factory)
    for name in LOGGER_NAMES:
        logger = logging.getLogger(name)
        for target in (logger, *logger.handlers):
            if not any(isinstance(f, RedactingFilter) for f in target.filters):
                target.addFilter(RedactingFilter())
