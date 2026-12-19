# 0002. Backend: Python 3.14, FastAPI and SQLite, managed by uv

**Status:** Accepted · **Date:** 2026-12-19

## Context
The owner's brief names Python, FastAPI, SQLite and Pytest. Apple's sources are SQLite databases. Analytics must be precise and heavily tested.

## Decision
- **Python 3.14** (the current stable release, installed project-locally by uv), with a src layout (`backend/src/appleecho`) and a locked dependency set (`uv.lock`).
- **FastAPI** for a small, typed JSON API, served by **uvicorn**. Pydantic models describe responses.
- **SQLite** through the standard library for the normalized store (`store/schema.sql`). Every connection to data we did not generate is read-only.
- **pytest** for tests, with **httpx2** for Starlette 1.x's test client (`httpx` is deprecated there). **ruff** for linting and formatting.
- Versions at adoption: FastAPI 0.168.3 (MIT), Starlette 1.11.2 (BSD-3-Clause), Pydantic 2.14.4 (MIT), uvicorn 0.58.0 (BSD-3-Clause), pytest 9.2.0 (MIT), httpx2 2.18.1 (BSD-3-Clause), ruff 0.17.8 (MIT), watchfiles 1.3.0 (MIT).

## Consequences
- The normalized store isolates analytics from Apple's schemas, which may change between macOS versions.
- Shipping Python in a signed Mac app (Phase 8) needs a frozen sidecar or a bundled runtime. Porting the data layer to Swift remains possible because the schema and metric definitions are documented.

## Alternatives considered
- **Node for the backend as well:** one language, but weaker data tooling, and the brief asks for Python.
- **An ORM (SQLAlchemy):** unnecessary for a small, read-mostly schema; plain SQL keeps the queries auditable.
