"""Placeholders for the Apple data providers (Phase 3). They cannot read anything.

These classes define where each Apple source will plug in, and nothing more. They contain no
file paths, open no files, call no operating-system APIs, and always report
``not_implemented``. ``REAL_DATA_EXTRACTION_ENABLED`` is a second, independent gate: the data
service refuses to use a real provider's records while it is ``False``, even if a provider
claimed to be implemented. Changing it is a Phase 3 decision that needs the owner's explicit,
recorded authorization (docs/PHASE_3_PLAN.md).
"""

import sqlite3
from contextlib import AbstractContextManager
from typing import Final

from appleecho.providers.base import (
    Completeness,
    DataCategory,
    DataMode,
    DataProvider,
    Probe,
    SourceNotImplementedError,
    SourceStatus,
)

#: Phase gate. Tests assert it is False; flipping it requires the owner's authorization.
REAL_DATA_EXTRACTION_ENABLED: Final = False

PHASE_GATE_REASON = "phase_3_not_authorized"


class _ApplePlaceholder(DataProvider):
    mode = DataMode.REAL
    implemented = False

    def probe(self) -> dict[DataCategory, Probe]:
        probe = Probe(SourceStatus.NOT_IMPLEMENTED, PHASE_GATE_REASON, Completeness.UNKNOWN)
        return dict.fromkeys(self.categories, probe)

    def open_records(self) -> AbstractContextManager[sqlite3.Connection]:
        raise SourceNotImplementedError("Reading Apple data is not implemented in this phase.")

    def fingerprint(self) -> str | None:
        return None


class AppleMessagesDataProvider(_ApplePlaceholder):
    """Phase 3: Messages metadata (and, only with consent, message text)."""

    id = "apple.messages"
    categories = frozenset({DataCategory.MESSAGES, DataCategory.MESSAGE_CONTENT})


class AppleCallHistoryDataProvider(_ApplePlaceholder):
    """Phase 3: FaceTime and phone calls from the call history."""

    id = "apple.call_history"
    categories = frozenset({DataCategory.FACETIME, DataCategory.PHONE})


class AppleContactsDataProvider(_ApplePlaceholder):
    """Phase 3: names through the Contacts framework, not by reading database files."""

    id = "apple.contacts"
    categories = frozenset({DataCategory.CONTACTS})


def apple_providers() -> tuple[DataProvider, ...]:
    return (
        AppleMessagesDataProvider(),
        AppleCallHistoryDataProvider(),
        AppleContactsDataProvider(),
    )
