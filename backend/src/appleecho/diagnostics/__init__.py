"""Safe diagnostics: what AppleEcho may print, log or return when something goes wrong.

Policy (docs/SECURITY.md, "Sensitive information"): prefer allowlisted fields over redacting
free text after the fact. Redaction exists as a second line of defence for log records that
third-party code (uvicorn, Starlette) formats itself.
"""

from appleecho.diagnostics.allowlist import (
    DiagnosticFieldError,
    SafeReport,
    count_bucket,
    diagnostic,
)
from appleecho.diagnostics.logging import RedactingFilter, install_log_redaction
from appleecho.diagnostics.redact import redact_text, safe_traceback

__all__ = [
    "DiagnosticFieldError",
    "RedactingFilter",
    "SafeReport",
    "count_bucket",
    "diagnostic",
    "install_log_redaction",
    "redact_text",
    "safe_traceback",
]
