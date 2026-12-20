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

#: Per-launch runtime files (the session token for the dev UI server). Git-ignored, mode 0700.
DEFAULT_RUNTIME_DIR = REPO_ROOT / ".run"

#: Persistent app state: consent, data mode, contact privacy rules. Git-ignored (under data/).
DEFAULT_STATE_DIR = REPO_ROOT / "data" / "state"

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8787

#: Interfaces the server may bind to. Anything else is refused (see server.py).
LOOPBACK_BIND_HOSTS = frozenset({"127.0.0.1", "localhost"})

#: Host headers the API answers. Blocks DNS-rebinding attacks from web pages (docs/SECURITY.md).
TRUSTED_HOST_HEADERS = ("127.0.0.1", "localhost")

#: Browser origins allowed to call the API: the Vite dev server and the production preview.
#: Any other Origin header is refused, and no CORS headers are ever sent (docs/SECURITY.md).
DEFAULT_ALLOWED_ORIGINS = frozenset(
    {
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:4173",
        "http://localhost:4173",
    }
)


@dataclass(frozen=True, slots=True)
class Settings:
    host: str = DEFAULT_HOST
    port: int = DEFAULT_PORT
    dataset_path: Path = field(default=DEFAULT_SYNTHETIC_DATASET)
    reload: bool = False
    #: Where the per-launch session token is published for the UI server. ``None`` (the default,
    #: used by tests) publishes nothing; the server entry point sets it.
    runtime_dir: Path | None = None
    #: Where consent and privacy settings persist. ``None`` keeps them in memory only (tests).
    state_dir: Path | None = None
    allowed_origins: frozenset[str] = DEFAULT_ALLOWED_ORIGINS
    #: Phase 2.5: OS permissions are simulated, never requested (docs/DATA_ACCESS.md).
    simulate_permissions: bool = True

    @classmethod
    def from_env(cls) -> Settings:
        env = os.environ

        def path(name: str, default: Path) -> Path:
            return Path(env.get(name, str(default))).expanduser().absolute()

        return cls(
            host=env.get("APPLEECHO_HOST", DEFAULT_HOST),
            port=int(env.get("APPLEECHO_PORT", str(DEFAULT_PORT))),
            dataset_path=path("APPLEECHO_DATASET", DEFAULT_SYNTHETIC_DATASET),
            reload=env.get("APPLEECHO_RELOAD", "0") == "1",
            runtime_dir=path("APPLEECHO_RUNTIME_DIR", DEFAULT_RUNTIME_DIR),
            state_dir=path("APPLEECHO_STATE_DIR", DEFAULT_STATE_DIR),
        )
