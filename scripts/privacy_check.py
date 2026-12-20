#!/usr/bin/env python3
"""AppleEcho privacy guard: refuse to commit private communication data.

Runs as the pre-commit hook (.githooks/pre-commit) and as `make privacy-check`. It blocks:

* paths that look like Apple databases, contacts exports, secrets, or data/export folders,
  the per-launch runtime folder (session token) and local review artifacts;
* any SQLite database, whatever it is called (detected from the file header);
* unusually large files, which are rarely source code.

It is a second line of defence behind .gitignore, not a replacement for it. Written for
Python 3.9+ so the macOS system interpreter can run it when the backend venv is absent.
"""

from __future__ import annotations

import argparse
import fnmatch
import os
import subprocess
import sys

BLOCKED_NAME_PATTERNS = (
    "*.db", "*.db-wal", "*.db-shm", "*.db-journal",
    "*.sqlite", "*.sqlite3", "*.sqlite-wal", "*.sqlite-shm",
    "*.storedata", "*.storedata-wal", "*.storedata-shm",
    "*.abcddb", "*.abcddb-wal", "*.abcddb-shm",
    "chat.db*", "callhistory.storedata*", "*.vcf", ".env", ".env.*",
)  # fmt: skip
BLOCKED_DIRECTORIES = ("data/", "exports/", "snapshots/", ".run/", ".review/")
ALLOWED_PATHS = ("data/README.md",)
SQLITE_HEADER = b"SQLite format 3\x00"
MAX_BYTES = 5 * 1024 * 1024


def reasons_to_block(path: str, head: bytes, size: int) -> list[str]:
    """Why ``path`` must not be committed (empty list if it is fine)."""
    if path in ALLOWED_PATHS:
        return []
    reasons = []
    name = path.rsplit("/", 1)[-1].lower()
    if any(fnmatch.fnmatchcase(name, pattern) for pattern in BLOCKED_NAME_PATTERNS):
        reasons.append("matches a private-data file pattern")
    if any(path.lower().startswith(folder) for folder in BLOCKED_DIRECTORIES):
        reasons.append("is inside a data, export, snapshot, runtime or review folder")
    if head.startswith(SQLITE_HEADER):
        reasons.append("is a SQLite database")
    if size > MAX_BYTES:
        reasons.append(f"is larger than {MAX_BYTES // (1024 * 1024)} MB")
    return reasons


def _git(*args: str) -> bytes:
    return subprocess.run(["git", *args], check=True, capture_output=True).stdout  # noqa: S603,S607


def _paths(raw: bytes) -> list[str]:
    return [p for p in raw.decode("utf-8", "surrogateescape").split("\0") if p]


def _staged_file(path: str) -> tuple[bytes, int]:
    size = int(_git("cat-file", "-s", f":{path}"))
    # Read only the header: a large file staged by mistake should not be loaded into memory.
    with subprocess.Popen(  # noqa: S603  (fixed argv, no shell)
        ["git", "cat-file", "blob", f":{path}"],  # noqa: S607  (git from PATH, like the hook)
        stdout=subprocess.PIPE,
    ) as blob:
        head = blob.stdout.read(len(SQLITE_HEADER)) if blob.stdout else b""
        blob.kill()
    return head, size


def _working_file(path: str) -> tuple[bytes, int] | None:
    if not os.path.isfile(path):
        return None  # deleted in the working tree
    with open(path, "rb") as handle:
        return handle.read(len(SQLITE_HEADER)), os.path.getsize(path)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Refuse to commit private communication data.")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--staged", action="store_true", help="check the staged snapshot")
    mode.add_argument("--all", action="store_true", help="check everything git would commit")
    args = parser.parse_args(argv)

    if args.staged:
        paths = _paths(_git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"))
    else:  # tracked files plus untracked, non-ignored files: what `git add -A` would take
        paths = _paths(_git("ls-files", "--cached", "--others", "--exclude-standard", "-z"))

    findings = []
    for path in paths:
        info = _staged_file(path) if args.staged else _working_file(path)
        if info is None:
            continue
        reasons = reasons_to_block(path, *info)
        if reasons:
            findings.append((path, reasons))

    if findings:
        print("AppleEcho privacy guard: refusing possible private data.\n", file=sys.stderr)
        for path, reasons in findings:
            print(f"  {path}: {'; '.join(reasons)}", file=sys.stderr)
        print(
            "\nSee docs/PRIVACY.md. If a file is genuinely safe, rename or move it; "
            "do not bypass this check.",
            file=sys.stderr,
        )
        return 1
    print(f"Privacy guard: {len(paths)} file(s) checked, nothing private found.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
