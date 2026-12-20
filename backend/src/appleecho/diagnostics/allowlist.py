"""Allowlisted diagnostics: the only shapes of information AppleEcho reports about data.

Used for structured log events and, from Phase 3, for the local probe scripts whose output a
development session (including an AI assistant) may read. A field that is not on the list is an
error, not something to redact later. Values are restricted to types that cannot carry a name,
number, address or message: booleans, enum-like codes, schema identifiers and bucketed counts.

Exact counts of a person's own communication are private statistics too. ``SafeReport`` turns
them into order-of-magnitude buckets unless the owner has explicitly authorized exact figures.
"""

import re
from collections.abc import Mapping
from dataclasses import dataclass, field

#: Field name → kind. ``code`` values must match ``_CODE``; ``identifier`` values are SQL schema
#: names (tables, columns), which are Apple's or ours, never the user's.
ALLOWED_FIELDS: Mapping[str, str] = {
    "event": "code",
    "error_code": "code",
    "source": "code",
    "source_status": "code",
    "permission": "code",
    "mode": "code",
    "capability": "code",
    "metric": "code",
    "macos_version": "code",
    "sqlite_version": "code",
    "schema_version": "int",
    "journal_mode": "code",
    "table": "identifier",
    "column": "identifier",
    "tables": "identifiers",
    "missing_tables": "identifiers",
    "missing_columns": "identifiers",
    "supported": "bool",
    "present": "bool",
    "integrity_ok": "bool",
    "wal_present": "bool",
    "row_count_bucket": "code",
    "duration_ms": "int",
    "year": "int",
    "generation": "code",
}

_CODE = re.compile(r"^[a-z0-9][a-z0-9_.:-]{0,63}$")
_IDENTIFIER = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,63}$")


class DiagnosticFieldError(ValueError):
    """A diagnostic used a field or value shape that is not allowlisted."""


def _check(name: str, value: object) -> object:
    kind = ALLOWED_FIELDS.get(name)
    if kind is None:
        raise DiagnosticFieldError(f"Field {name!r} is not an allowlisted diagnostic field.")
    ok = False
    match kind:
        case "code":
            ok = isinstance(value, str) and bool(_CODE.match(value))
        case "identifier":
            ok = isinstance(value, str) and bool(_IDENTIFIER.match(value))
        case "identifiers":
            ok = isinstance(value, list | tuple) and all(
                isinstance(v, str) and _IDENTIFIER.match(v) for v in value
            )
        case "int":
            ok = isinstance(value, int) and not isinstance(value, bool)
        case "bool":
            ok = isinstance(value, bool)
    if not ok:
        # The value itself is deliberately not included in the message.
        raise DiagnosticFieldError(f"Field {name!r} needs a {kind} value.")
    return list(value) if kind == "identifiers" else value  # type: ignore[arg-type]


def diagnostic(**fields: object) -> dict[str, object]:
    """Build a structured diagnostic, refusing any field or value outside the allowlist."""
    return {name: _check(name, value) for name, value in fields.items()}


def count_bucket(n: int) -> str:
    """An order-of-magnitude bucket: ``0``, ``1-9``, ``10-99``, … ``1000000+``."""
    if n < 0:
        raise ValueError("counts are never negative")
    if n == 0:
        return "0"
    if n >= 1_000_000:
        return "1000000+"
    low = 10 ** (len(str(n)) - 1)
    return f"{low}-{low * 10 - 1}" if low > 1 else "1-9"


@dataclass
class SafeReport:
    """A probe report that is safe to show in a development session.

    ``add_count`` stores a bucket, never the exact number, unless ``exact_counts_authorized`` was
    set from an explicit, recorded owner authorization.
    """

    exact_counts_authorized: bool = False
    entries: list[dict[str, object]] = field(default_factory=list)

    def add(self, **fields: object) -> None:
        self.entries.append(diagnostic(**fields))

    def add_count(self, *, event: str, n: int, **fields: object) -> None:
        entry = diagnostic(event=event, **fields)
        if self.exact_counts_authorized:
            entry["row_count"] = int(n)
        else:
            entry["row_count_bucket"] = count_bucket(n)
        self.entries.append(entry)

    def lines(self) -> list[str]:
        return [
            " ".join(f"{k}={','.join(v) if isinstance(v, list) else v}" for k, v in e.items())
            for e in self.entries
        ]
