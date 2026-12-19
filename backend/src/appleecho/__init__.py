"""AppleEcho backend: privacy-first, local-only communication analytics.

AppleEcho is an independent project. It is not affiliated with, endorsed by, or sponsored by
Apple Inc.
"""

from importlib.metadata import PackageNotFoundError, version

try:
    __version__ = version("appleecho")
except PackageNotFoundError:  # pragma: no cover - source tree without an installed package
    __version__ = "0.0.0+unknown"
