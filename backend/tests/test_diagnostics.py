"""Allowlisted diagnostics and redaction (docs/SECURITY.md, "Sensitive information")."""

import pytest

from appleecho.diagnostics import (
    DiagnosticFieldError,
    SafeReport,
    count_bucket,
    diagnostic,
    redact_text,
    safe_traceback,
)


def test_allowlisted_fields_pass() -> None:
    entry = diagnostic(
        event="schema_checked", table="message", missing_columns=["date_edited"], supported=True,
        schema_version=3,
    )  # fmt: skip
    assert entry["missing_columns"] == ["date_edited"]


@pytest.mark.parametrize(
    "fields",
    [
        {"contact_name": "Avery"},  # not an allowlisted field
        {"event": "Avery Lindqvist"},  # a code cannot contain spaces or capitals
        {"table": "message; DROP"},  # identifiers only
        {"supported": "yes"},  # booleans only
        {"schema_version": True},  # bool is not an int here
        {"error_code": "+1 202 555 0142"},
    ],
)
def test_anything_else_is_refused_without_echoing_the_value(fields: dict[str, object]) -> None:
    with pytest.raises(DiagnosticFieldError) as err:
        diagnostic(**fields)
    for value in fields.values():
        assert str(value) not in str(err.value)


@pytest.mark.parametrize(
    ("n", "bucket"),
    [
        (0, "0"),
        (1, "1-9"),
        (9, "1-9"),
        (10, "10-99"),
        (17809, "10000-99999"),
        (5_000_000, "1000000+"),
    ],
)
def test_counts_become_buckets(n: int, bucket: str) -> None:
    assert count_bucket(n) == bucket


def test_reports_hide_exact_counts_unless_authorized() -> None:
    report = SafeReport()
    report.add_count(event="rows_read", n=17809, table="message")
    assert "17809" not in " ".join(report.lines())
    assert "row_count_bucket=10000-99999" in report.lines()[0]
    authorized = SafeReport(exact_counts_authorized=True)
    authorized.add_count(event="rows_read", n=17809, table="message")
    assert "row_count=17809" in authorized.lines()[0]


def test_redaction_patterns() -> None:
    text = (
        "Bearer abc.def-123 for ada@example.com at +1 (202) 555-0142 or 2025550142, "
        "file /Users/someone/Library/x, year 2026"
    )
    out = redact_text(text, secrets=("abc",))
    for leak in ("abc.def", "ada@example.com", "555-0142", "2025550142", "someone"):
        assert leak not in out
    assert "2026" in out  # short numbers such as years survive


def test_safe_tracebacks_drop_the_message() -> None:
    try:
        {}["Avery Lindqvist"]
    except KeyError as exc:
        trace = safe_traceback(exc)
    assert "Avery" not in trace
    assert "builtins.KeyError (message withheld)" in trace
    assert "test_diagnostics.py" in trace
