"""Privacy guards. See docs/PRIVACY.md for the policy these enforce."""

from appleecho.privacy.guards import (
    PROTECTED_LOCATIONS,
    ProtectedPathError,
    ensure_not_protected,
    is_protected,
)

__all__ = ["PROTECTED_LOCATIONS", "ProtectedPathError", "ensure_not_protected", "is_protected"]
