"""Data providers: the only way analytics receive communication records (docs/DATA_ACCESS.md)."""

from appleecho.providers.apple import (
    REAL_DATA_EXTRACTION_ENABLED,
    AppleCallHistoryDataProvider,
    AppleContactsDataProvider,
    AppleMessagesDataProvider,
    apple_providers,
)
from appleecho.providers.base import (
    USABLE_STATUSES,
    Completeness,
    DataCategory,
    DataMode,
    DataModeMismatchError,
    DataProvider,
    PermissionState,
    Probe,
    ProviderError,
    SourceNotImplementedError,
    SourceStatus,
    SourceUnavailableError,
)
from appleecho.providers.synthetic import SyntheticDataProvider

__all__ = [
    "REAL_DATA_EXTRACTION_ENABLED",
    "USABLE_STATUSES",
    "AppleCallHistoryDataProvider",
    "AppleContactsDataProvider",
    "AppleMessagesDataProvider",
    "Completeness",
    "DataCategory",
    "DataMode",
    "DataModeMismatchError",
    "DataProvider",
    "PermissionState",
    "Probe",
    "ProviderError",
    "SourceNotImplementedError",
    "SourceStatus",
    "SourceUnavailableError",
    "SyntheticDataProvider",
    "apple_providers",
]
