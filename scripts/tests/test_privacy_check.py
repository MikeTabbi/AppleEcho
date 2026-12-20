"""Tests for the repository privacy guard (scripts/privacy_check.py) and .gitignore coverage."""

import subprocess
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "scripts"))

import privacy_check  # noqa: E402

SQLITE = b"SQLite format 3\x00" + b"\x00" * 84


def git(cwd: Path, *args: str) -> str:
    return subprocess.run(
        ["git", *args], cwd=cwd, check=True, capture_output=True, text=True
    ).stdout


@pytest.fixture
def repo(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    git(tmp_path, "init", "-q")
    monkeypatch.chdir(tmp_path)
    return tmp_path


def stage(repo: Path, path: str, content: bytes) -> None:
    target = repo / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    git(repo, "add", "-f", path)


@pytest.mark.parametrize(
    ("path", "content"),
    [
        ("chat.db", b"anything"),
        ("Backup/CHAT.DB-wal", b"anything"),  # case-insensitive, like APFS
        ("CallHistory.storedata", b"anything"),
        ("contacts/export.vcf", b"BEGIN:VCARD"),
        ("data/sample.json", b"{}"),
        ("exports/recap.png", b"\x89PNG"),
        ("notes/innocent.txt", SQLITE),  # a database hiding behind a harmless name
        (".env", b"TOKEN=x"),
        (".run/session.json", b'{"token": "x"}'),  # the per-launch API token
        (".review/personality.png", b"\x89PNG"),
    ],
)
def test_staged_private_data_is_blocked(repo: Path, path: str, content: bytes) -> None:
    stage(repo, path, content)
    assert privacy_check.main(["--staged"]) == 1


def test_ordinary_source_files_pass(repo: Path) -> None:
    stage(repo, "src/call_history.py", b"def parse(): ...\n")
    stage(repo, "data/README.md", b"# data\n")
    assert privacy_check.main(["--staged"]) == 0


def test_all_mode_checks_untracked_files_too(repo: Path) -> None:
    (repo / "scratch.sqlite").write_bytes(SQLITE)
    assert privacy_check.main(["--all"]) == 1


def test_large_files_are_blocked() -> None:
    assert privacy_check.reasons_to_block("video.mov", b"", privacy_check.MAX_BYTES + 1)


@pytest.mark.parametrize(
    "path",
    [
        "data/synthetic/appleecho-synthetic.db",
        "data/anything.json",
        "exports/recap-2026.png",
        "snapshots/chat.db",
        "somewhere/chat.db-wal",
        "somewhere/CallHistory.storedata",
        "contacts.vcf",
        "store.sqlite3",
        ".env",
        "backend/.venv/bin/python",
        "frontend/node_modules/react/index.js",
        ".tools/node/bin/node",
        ".run/session.json",
        ".review/screens/overview.png",
    ],
)
def test_gitignore_covers_private_and_generated_paths(path: str) -> None:
    result = subprocess.run(["git", "check-ignore", "-q", path], cwd=REPO, check=False)
    assert result.returncode == 0, f"{path} is not ignored"


@pytest.mark.parametrize("path", ["data/README.md", "backend/src/appleecho/call_history.py"])
def test_gitignore_keeps_source_and_docs(path: str) -> None:
    result = subprocess.run(["git", "check-ignore", "-q", path], cwd=REPO, check=False)
    assert result.returncode == 1, f"{path} is ignored but should be tracked"
