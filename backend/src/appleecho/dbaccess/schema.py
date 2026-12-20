"""Schema introspection and capability detection.

Apple's databases are undocumented and change between macOS versions, so nothing assumes a
layout. A *profile* names the tables and columns a reader needs, which versions it has been
validated against, and the optional capabilities that light up when extra columns exist. A
missing requirement produces ``SchemaUnsupportedError`` that lists schema identifiers, never data.
"""

import sqlite3
from collections.abc import Iterable
from dataclasses import dataclass, field

from appleecho.dbaccess.errors import DatabaseEmptyError, SchemaUnsupportedError, translate


@dataclass(frozen=True, slots=True)
class ColumnInfo:
    name: str
    type: str
    notnull: bool
    primary_key: bool


@dataclass(frozen=True, slots=True)
class SchemaInfo:
    tables: dict[str, tuple[ColumnInfo, ...]]
    user_version: int
    journal_mode: str

    def columns(self, table: str) -> frozenset[str]:
        return frozenset(c.name for c in self.tables.get(table, ()))

    def has(self, table: str, *columns: str) -> bool:
        return table in self.tables and set(columns) <= self.columns(table)


def inspect_schema(conn: sqlite3.Connection, *, label: str) -> SchemaInfo:
    """Tables and columns (from ``sqlite_schema`` and ``pragma_table_info``). Reads no rows."""
    try:
        names = [
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_schema WHERE type = 'table'"
                " AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name"
            )
        ]
        tables = {
            name: tuple(
                ColumnInfo(row[0], row[1] or "", bool(row[2]), bool(row[3]))
                for row in conn.execute(
                    'SELECT name, type, "notnull", pk FROM pragma_table_info(?) ORDER BY cid',
                    (name,),
                )
            )
            for name in names
        }
        user_version = int(conn.execute("PRAGMA user_version").fetchone()[0])
        journal_mode = str(conn.execute("PRAGMA journal_mode").fetchone()[0])
    except sqlite3.Error as exc:
        raise translate(exc, label) from None
    return SchemaInfo(tables=tables, user_version=user_version, journal_mode=journal_mode)


@dataclass(frozen=True, slots=True)
class Requirement:
    table: str
    columns: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True)
class Capability:
    id: str
    requires: tuple[Requirement, ...]


@dataclass(frozen=True, slots=True)
class SchemaProfile:
    name: str
    required: tuple[Requirement, ...]
    capabilities: tuple[Capability, ...] = ()
    #: Versions validated against; ``None`` means "not version-gated" (check columns only).
    supported_versions: frozenset[int] | None = None


@dataclass(frozen=True, slots=True)
class CapabilityReport:
    supported: dict[str, bool]
    missing: dict[str, tuple[str, ...]] = field(default_factory=dict)


def _missing(schema: SchemaInfo, reqs: Iterable[Requirement]) -> tuple[list[str], list[str]]:
    tables, columns = [], []
    for req in reqs:
        if req.table not in schema.tables:
            tables.append(req.table)
            continue
        present = schema.columns(req.table)
        columns += [f"{req.table}.{c}" for c in req.columns if c not in present]
    return tables, columns


def detect_capabilities(schema: SchemaInfo, capabilities: Iterable[Capability]) -> CapabilityReport:
    supported: dict[str, bool] = {}
    missing: dict[str, tuple[str, ...]] = {}
    for capability in capabilities:
        tables, columns = _missing(schema, capability.requires)
        supported[capability.id] = not tables and not columns
        if tables or columns:
            missing[capability.id] = (*tables, *columns)
    return CapabilityReport(supported=supported, missing=missing)


def check_profile(schema: SchemaInfo, profile: SchemaProfile, *, label: str) -> CapabilityReport:
    """Raise unless the schema meets the profile; return which optional capabilities exist."""
    if not schema.tables:
        raise DatabaseEmptyError(label)
    if (
        profile.supported_versions is not None
        and schema.user_version not in profile.supported_versions
    ):
        raise SchemaUnsupportedError(label, version=schema.user_version)
    tables, columns = _missing(schema, profile.required)
    if tables or columns:
        raise SchemaUnsupportedError(
            label, missing_tables=tuple(tables), missing_columns=tuple(columns)
        )
    return detect_capabilities(schema, profile.capabilities)
