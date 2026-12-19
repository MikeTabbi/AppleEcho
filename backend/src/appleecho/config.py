"""Runtime configuration with safe, local-only defaults.

Settings come from environment variables so tests and future packaging can override them without
code changes. Nothing here enables network access beyond the loopback interface.
"""

import os
from dataclasses import dataclass, field
from pathlib import Path

#: Repository root in a source checkout (backend/src/appleecho/config.py -> repo root).
REPO_ROOT = Path(__file__).resolve().parents[3]

#: Where `make synth` writes the deterministic synthetic dataset (git-ignored).
DEFAULT_SYNTHETIC_DATASET = REPO_ROOT / "data" / "synthetic" / "appleecho-synthetic.db"

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8787

#: Interfaces the server may bind to. Anything else is refused (see server.py).
LOOPBACK_BIND_HOSTS = frozenset({"127.0.0.1", "localhost"})

#: Host headers the API answers. Blocks DNS-rebinding attacks from web pages (docs/PRIVACY.md).
TRUSTED_HOST_HEADERS = ("127.0.0.1", "localhost")


@dataclass(frozen=True, slots=True)
class Settings:
    host: str = DEFAULT_HOST
    port: int = DEFAULT_PORT
    dataset_path: Path = field(default=DEFAULT_SYNTHETIC_DATASET)
    reload: bool = False

    @classmethod
    def from_env(cls) -> Settings:
        env = os.environ
        return cls(
            host=env.get("APPLEECHO_HOST", DEFAULT_HOST),
            port=int(env.get("APPLEECHO_PORT", str(DEFAULT_PORT))),
            dataset_path=Path(env.get("APPLEECHO_DATASET", str(DEFAULT_SYNTHETIC_DATASET)))
            .expanduser()
            .absolute(),
            reload=env.get("APPLEECHO_RELOAD", "0") == "1",
        )
