# 0007. A project-local, checksum-verified toolchain

**Status:** Accepted · **Date:** 2026-12-19

## Context
The brief asks for project-local dependencies and isolated environments. The Mac has no Homebrew, no global Node and only the system Python 3.9.6. Installing global tools would change the owner's machine outside the project.

## Decision
- `toolchain.env` pins **uv 0.14.0**, **Python 3.14** and **Node 26.15.1** (LTS).
- `scripts/bootstrap-toolchain.sh` (run by `make bootstrap` and `make setup`) downloads uv from its GitHub release and Node from nodejs.org, **verifies each SHA-256** against the published checksums, and installs both into `.tools/`. uv then installs CPython into `.tools/python` with `--no-bin`, so nothing is written to `~/.local/bin`.
- Caches (`UV_CACHE_DIR`, `npm_config_cache`) live in `.tools/cache`. The backend virtual environment is `backend/.venv`, and the frontend packages are `frontend/node_modules`. All are git-ignored.
- The Makefile calls tools by absolute path. GNU Make 3.81 ignores an exported `PATH` for recipe lines it runs without a shell. `scripts/env.sh` sets up an interactive shell.
- The pre-commit hook prefers the backend venv's Python and falls back to the system `python3`, so the guard is written for Python 3.9+.

## Consequences
- `rm -rf .tools backend/.venv frontend/node_modules` removes every installed tool. Nothing global changes.
- Updating a tool means editing `toolchain.env` and re-running `make bootstrap`.
- The first setup needs a network connection to download the tools and packages. After that, running AppleEcho needs none.

## Alternatives considered
- **Homebrew or global installs:** changes the machine outside the project.
- **nvm or pyenv:** more moving parts, and still writes to the home directory.
