"""Provenance and coverage of the dataset in a store, as served by ``GET /api/dataset``."""

import json
import sqlite3
from typing import Literal

from pydantic import BaseModel


class DatasetCounts(BaseModel):
    contacts: int
    conversations: int
    group_conversations: int
    messages: int
    calls: int


class DatasetInfo(BaseModel):
    source: Literal["synthetic", "apple-local"]
    is_synthetic: bool
    schema_version: int
    generator: str | None = None
    generator_version: str | None = None
    seed: int | None = None
    fingerprint: str | None = None
    timezone: str
    years: list[int]
    first_event_local: str | None
    last_event_local: str | None
    counts: DatasetCounts


_EVENTS = """
    SELECT sent_utc AS utc, sent_local AS local FROM messages
    UNION ALL
    SELECT started_utc, started_local FROM calls
"""


def _scalar(conn: sqlite3.Connection, sql: str) -> int:
    return int(conn.execute(sql).fetchone()[0])


def _edge_event(conn: sqlite3.Connection, order: Literal["ASC", "DESC"]) -> str | None:
    row = conn.execute(f"SELECT local FROM ({_EVENTS}) ORDER BY utc {order} LIMIT 1").fetchone()  # noqa: S608 - order is a Literal
    return row[0] if row else None


def read_dataset_info(conn: sqlite3.Connection) -> DatasetInfo:
    meta = {row[0]: row[1] for row in conn.execute("SELECT key, value FROM dataset_meta")}
    source = meta["source"]
    return DatasetInfo(
        source=source,
        is_synthetic=source == "synthetic",
        schema_version=int(meta["schema_version"]),
        generator=meta.get("generator"),
        generator_version=meta.get("generator_version"),
        seed=int(meta["seed"]) if "seed" in meta else None,
        fingerprint=meta.get("fingerprint"),
        timezone=meta["timezone"],
        years=json.loads(meta["years"]),
        first_event_local=_edge_event(conn, "ASC"),
        last_event_local=_edge_event(conn, "DESC"),
        counts=DatasetCounts(
            contacts=_scalar(conn, "SELECT COUNT(*) FROM contacts"),
            conversations=_scalar(conn, "SELECT COUNT(*) FROM conversations"),
            group_conversations=_scalar(
                conn, "SELECT COUNT(*) FROM conversations WHERE kind = 'group'"
            ),
            messages=_scalar(conn, "SELECT COUNT(*) FROM messages"),
            calls=_scalar(conn, "SELECT COUNT(*) FROM calls"),
        ),
    )
