"""The data-provider contract: where communication records come from, kept apart from analytics.

A provider supplies one or more *data categories* (Messages metadata, FaceTime, phone calls,
Contacts, message content) as records in AppleEcho's normalized store schema
(``store/schema.sql``). Analytics only ever see a read-only connection to that schema, so no
metric or Wrapped scene knows, or can ask, whether its numbers came from synthetic or authorized
real data. The mode travels separately, in provenance, so it is always shown.

Rules every provider follows (docs/DATA_ACCESS.md):

* ``probe()`` reports availability without reading communication records.
* ``open_records()`` yields a read-only connection, and refuses a store whose recorded source does
  not match the provider's mode, so synthetic and real records cannot be mixed by accident.
* A provider never substitutes another provider's data when its own is missing.
"""

import sqlite3
from abc import ABC, abstractmethod
from contextlib import AbstractContextManager
from dataclasses import dataclass
from enum import StrEnum
from typing import ClassVar


class DataMode(StrEnum):
    SYNTHETIC = "synthetic"
    REAL = "real"  # authorized data from this Mac (Phase 3 onwards)


class DataCategory(StrEnum):
    MESSAGES = "messages"  # Messages metadata: who, when, direction, service; never bodies
    FACETIME = "facetime"
    PHONE = "phone"
    CONTACTS = "contacts"  # names for the people behind phone numbers and email addresses
    MESSAGE_CONTENT = "message_content"  # optional text analytics; off by default


class SourceStatus(StrEnum):
    AVAILABLE = "available"
    PARTIAL = "partial"  # some records are readable, some known to be missing
    UNAVAILABLE = "unavailable"  # e.g. the source does not exist on this Mac
    UNSUPPORTED = "unsupported"  # e.g. an unrecognized schema version
    PERMISSION_DENIED = "permission_denied"  # the operating system refused access
    DISABLED = "disabled"  # the user has not enabled it in AppleEcho (or turned it off)
    ERROR = "error"
    NOT_IMPLEMENTED = "not_implemented"  # Phase 2.5 placeholders


#: Statuses whose records analytics may use.
USABLE_STATUSES = frozenset({SourceStatus.AVAILABLE, SourceStatus.PARTIAL})


class PermissionState(StrEnum):
    NOT_REQUIRED = "not_required"  # synthetic data needs no operating-system permission
    NOT_DETERMINED = "not_determined"
    GRANTED = "granted"
    DENIED = "denied"


class Completeness(StrEnum):
    """Whether the records are known to be everything. Observed range is not proof."""

    COMPLETE = "complete"  # known by construction (synthetic data)
    PARTIAL = "partial"  # known gaps
    UNKNOWN = "unknown"  # the default for real data: AppleEcho cannot prove completeness


@dataclass(frozen=True, slots=True)
class Probe:
    status: SourceStatus
    reason: str  # a stable code, safe to log and show (see docs/DATA_ACCESS.md)
    completeness: Completeness


class ProviderError(RuntimeError):
    """Base class. Messages are fixed, safe sentences: never paths, names or record values."""

    code = "provider_error"


class SourceNotImplementedError(ProviderError):
    code = "source_not_implemented"


class DataModeMismatchError(ProviderError):
    code = "data_mode_mismatch"


class SourceUnavailableError(ProviderError):
    code = "source_unavailable"


class DataProvider(ABC):
    id: ClassVar[str]
    mode: ClassVar[DataMode]
    categories: ClassVar[frozenset[DataCategory]]
    implemented: ClassVar[bool]

    @abstractmethod
    def probe(self) -> dict[DataCategory, Probe]:
        """Availability of each category this provider supplies. Reads no communication records."""

    @abstractmethod
    def open_records(self) -> AbstractContextManager[sqlite3.Connection]:
        """A read-only connection to normalized records. Raises ``ProviderError`` subclasses."""

    @abstractmethod
    def fingerprint(self) -> str | None:
        """A stable identifier of the records' content, used to key caches."""
