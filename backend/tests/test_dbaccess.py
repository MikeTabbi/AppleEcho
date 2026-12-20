"""Safe SQLite access, exercised only on synthetic databases built in temporary folders."""

import hashlib
import os
import sqlite3
import stat
import threading
import time
from pathlib import Path

import pytest

from appleecho.dbaccess import (
    Capability,
    DatabaseCorruptError,
    DatabaseEmptyError,
    DatabaseLockedError,
    DatabaseMissingError,
    DatabaseUnreadableError,
    Requirement,
    SchemaProfile,
    SchemaUnsupportedError,
    UnsafePathError,
    WriteAttemptError,
    check_profile,
    file_state,
    inspect_schema,
    open_readonly,
    quick_check,
    read_transaction,
    remove_stale_snapshots,
    snapshot,
    validate_source_path,
)
from appleecho.dbaccess.snapshot import MARKER, PREFIX

LABEL = "test database"


def make_db(path: Path, *, wal: bool = False, rows: int = 3, user_version: int = 0) -> Path:
    conn = sqlite3.connect(path)
    if wal:
        conn.execute("PRAGMA journal_mode=WAL")
    conn.execute(
        "CREATE TABLE message (ROWID INTEGER PRIMARY KEY, date INTEGER, is_from_me INTEGER)"
    )
    conn.execute("CREATE TABLE handle (ROWID INTEGER PRIMARY KEY, id TEXT)")
    conn.execute("CREATE INDEX message_by_date ON message (date)")  # gives REINDEX real work
    conn.executemany(
        "INSERT INTO message (date, is_from_me) VALUES (?, ?)", [(i, i % 2) for i in range(rows)]
    )
    conn.execute(f"PRAGMA user_version = {user_version}")
    conn.commit()
    conn.close()
    return path


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


# ── Opening ──────────────────────────────────────────────────────────────────────────────────


def test_reads_work_and_report_the_schema(tmp_path: Path) -> None:
    db = make_db(tmp_path / "a.db", user_version=7)
    with open_readonly(db, label=LABEL) as conn:
        assert conn.execute("SELECT COUNT(*) FROM message").fetchone()[0] == 3
        schema = inspect_schema(conn, label=LABEL)
    assert set(schema.tables) == {"message", "handle"}
    assert schema.has("message", "date", "is_from_me")
    assert schema.user_version == 7
    assert schema.journal_mode == "delete"


def test_missing_database(tmp_path: Path) -> None:
    with (
        pytest.raises(DatabaseMissingError) as err,
        open_readonly(tmp_path / "nope.db", label=LABEL),
    ):
        pass
    assert err.value.code == "database_missing"


@pytest.mark.skipif(os.geteuid() == 0, reason="root can read anything")
def test_unreadable_database(tmp_path: Path) -> None:
    db = make_db(tmp_path / "locked-down.db")
    db.chmod(0)
    try:
        with pytest.raises(DatabaseUnreadableError), open_readonly(db, label=LABEL):
            pass
    finally:
        db.chmod(0o600)


def test_empty_file_has_no_tables(tmp_path: Path) -> None:
    db = tmp_path / "empty.db"
    db.write_bytes(b"")
    with open_readonly(db, label=LABEL) as conn:
        schema = inspect_schema(conn, label=LABEL)
    assert schema.tables == {}
    with pytest.raises(DatabaseEmptyError):
        check_profile(schema, SchemaProfile("any", required=()), label=LABEL)


def test_garbage_is_reported_as_corrupt(tmp_path: Path) -> None:
    db = tmp_path / "garbage.db"
    db.write_bytes(os.urandom(8192))
    with pytest.raises(DatabaseCorruptError), open_readonly(db, label=LABEL):
        pass


def test_damaged_pages_fail_the_quick_check(tmp_path: Path) -> None:
    db = make_db(tmp_path / "damaged.db", rows=2000)
    data = bytearray(db.read_bytes())
    page = 4096
    for n in range(1, 6):  # overwrite the b-tree headers of pages 2 to 6
        data[n * page : n * page + 12] = b"\xff" * 12
    db.write_bytes(bytes(data))
    with pytest.raises(DatabaseCorruptError), open_readonly(db, label=LABEL) as conn:
        quick_check(conn, label=LABEL)
        conn.execute("SELECT SUM(date) FROM message").fetchone()


def test_a_locked_database_reports_locked(tmp_path: Path) -> None:
    db = make_db(tmp_path / "busy.db")  # rollback-journal mode: a writer blocks readers
    writer = sqlite3.connect(db, isolation_level=None)
    writer.execute("BEGIN EXCLUSIVE")
    try:
        with (
            pytest.raises(DatabaseLockedError),
            open_readonly(db, label=LABEL, busy_timeout_ms=100) as conn,
        ):
            conn.execute("SELECT COUNT(*) FROM message").fetchone()
    finally:
        writer.execute("ROLLBACK")
        writer.close()


def test_a_short_lock_is_waited_out(tmp_path: Path) -> None:
    db = make_db(tmp_path / "brief.db")
    writer = sqlite3.connect(db, isolation_level=None, check_same_thread=False)
    writer.execute("BEGIN EXCLUSIVE")
    release = threading.Timer(0.15, lambda: writer.execute("ROLLBACK"))
    release.start()
    try:
        with open_readonly(db, label=LABEL, busy_timeout_ms=3000) as conn:
            assert conn.execute("SELECT COUNT(*) FROM message").fetchone()[0] == 3
    finally:
        release.join()
        writer.close()


# ── Never writing ────────────────────────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    "sql",
    [
        "INSERT INTO message (date, is_from_me) VALUES (1, 1)",
        "UPDATE message SET date = 0",
        "DELETE FROM message",
        "DROP TABLE handle",
        "CREATE TABLE evil (x)",
        "CREATE TEMP TABLE evil (x)",
        "ALTER TABLE message ADD COLUMN x",
        "ATTACH DATABASE ':memory:' AS other",
        "PRAGMA query_only = OFF",
        "PRAGMA user_version = 99",
        "PRAGMA journal_mode = DELETE",
        "PRAGMA writable_schema = ON",
        "VACUUM",
        "REINDEX",
        "ANALYZE",
    ],
)
def test_every_kind_of_write_is_refused_and_the_file_is_untouched(tmp_path: Path, sql: str) -> None:
    db = make_db(tmp_path / "source.db", wal=True)
    before_hash, before_state = digest(db), file_state(db)
    with pytest.raises(WriteAttemptError) as err, open_readonly(db, label=LABEL) as conn:
        conn.execute(sql)
    assert err.value.code == "write_refused"
    assert digest(db) == before_hash
    assert file_state(db)[0] == before_state[0]  # main file size and mtime unchanged


def test_vacuum_into_cannot_copy_out(tmp_path: Path) -> None:
    db = make_db(tmp_path / "source.db")
    target = tmp_path / "copy.db"
    with pytest.raises(WriteAttemptError), open_readonly(db, label=LABEL) as conn:
        conn.execute(f"VACUUM INTO '{target}'")
    assert not target.exists()


# ── WAL and consistency ──────────────────────────────────────────────────────────────────────


def test_committed_wal_transactions_are_visible_and_uncommitted_ones_are_not(
    tmp_path: Path,
) -> None:
    db = make_db(tmp_path / "live.db", wal=True)
    writer = sqlite3.connect(db, isolation_level=None)
    writer.execute("PRAGMA wal_autocheckpoint = 0")  # keep new pages in the -wal file
    writer.execute("INSERT INTO message (date, is_from_me) VALUES (100, 1)")
    writer.execute("BEGIN")
    writer.execute("INSERT INTO message (date, is_from_me) VALUES (200, 1)")  # not committed
    try:
        assert Path(f"{db}-wal").stat().st_size > 0
        with open_readonly(db, label=LABEL) as conn:
            dates = [r[0] for r in conn.execute("SELECT date FROM message ORDER BY date")]
        assert 100 in dates and 200 not in dates
    finally:
        writer.execute("ROLLBACK")
        writer.close()


def test_a_read_transaction_sees_one_consistent_snapshot(tmp_path: Path) -> None:
    db = make_db(tmp_path / "live.db", wal=True)
    writer = sqlite3.connect(db, isolation_level=None)
    with open_readonly(db, label=LABEL) as conn:
        with read_transaction(conn, label=LABEL):
            before = conn.execute("SELECT COUNT(*) FROM message").fetchone()[0]
            writer.execute("INSERT INTO message (date, is_from_me) VALUES (9, 0)")
            during = conn.execute("SELECT COUNT(*) FROM message").fetchone()[0]
        after = conn.execute("SELECT COUNT(*) FROM message").fetchone()[0]
    writer.close()
    assert before == during == 3
    assert after == 4


# ── Schema capabilities ──────────────────────────────────────────────────────────────────────

PROFILE = SchemaProfile(
    name="messages-like",
    required=(
        Requirement("message", ("ROWID", "date", "is_from_me")),
        Requirement("handle", ("id",)),
    ),
    capabilities=(
        Capability("edited_messages", (Requirement("message", ("date_edited",)),)),
        Capability("handles", (Requirement("handle", ("id",)),)),
    ),
    supported_versions=frozenset({0, 1}),
)


def test_capabilities_light_up_only_when_columns_exist(tmp_path: Path) -> None:
    db = make_db(tmp_path / "a.db")
    with open_readonly(db, label=LABEL) as conn:
        report = check_profile(inspect_schema(conn, label=LABEL), PROFILE, label=LABEL)
    assert report.supported == {"edited_messages": False, "handles": True}
    assert report.missing == {"edited_messages": ("message.date_edited",)}


def test_missing_tables_and_columns_are_named(tmp_path: Path) -> None:
    db = tmp_path / "odd.db"
    conn = sqlite3.connect(db)
    conn.execute("CREATE TABLE message (ROWID INTEGER PRIMARY KEY, date INTEGER)")
    conn.commit()
    conn.close()
    with open_readonly(db, label=LABEL) as ro:
        schema = inspect_schema(ro, label=LABEL)
    with pytest.raises(SchemaUnsupportedError) as err:
        check_profile(schema, PROFILE, label=LABEL)
    assert err.value.missing_tables == ("handle",)
    assert err.value.missing_columns == ("message.is_from_me",)


def test_an_unexpected_schema_version_is_unsupported(tmp_path: Path) -> None:
    db = make_db(tmp_path / "future.db", user_version=42)
    with open_readonly(db, label=LABEL) as conn:
        schema = inspect_schema(conn, label=LABEL)
    with pytest.raises(SchemaUnsupportedError) as err:
        check_profile(schema, PROFILE, label=LABEL)
    assert err.value.version == 42


# ── Snapshots ────────────────────────────────────────────────────────────────────────────────


def test_snapshots_are_consistent_private_and_deleted(tmp_path: Path) -> None:
    db = make_db(tmp_path / "live.db", wal=True)
    writer = sqlite3.connect(db, isolation_level=None)
    writer.execute("PRAGMA wal_autocheckpoint = 0")
    writer.execute("INSERT INTO message (date, is_from_me) VALUES (777, 1)")  # lives in the WAL
    root = tmp_path / "snapshots"
    before = digest(db)
    with open_readonly(db, label=LABEL) as conn, snapshot(conn, label=LABEL, root=root) as copy:
        assert stat.S_IMODE(copy.stat().st_mode) == 0o600
        assert stat.S_IMODE(copy.parent.stat().st_mode) == 0o700
        check = sqlite3.connect(copy)
        assert check.execute("SELECT COUNT(*) FROM message WHERE date = 777").fetchone()[0] == 1
        assert check.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        check.close()
        folder = copy.parent
    assert digest(db) == before  # measured before the test's own writer checkpoints on close
    writer.close()
    assert not folder.exists()
    assert list(root.iterdir()) == []


def test_snapshots_are_deleted_when_the_block_fails(tmp_path: Path) -> None:
    db = make_db(tmp_path / "a.db")
    root = tmp_path / "snapshots"
    with (
        pytest.raises(RuntimeError),
        open_readonly(db, label=LABEL) as conn,
        snapshot(conn, label=LABEL, root=root),
    ):
        raise RuntimeError("import failed")
    assert list(root.iterdir()) == []


def test_stale_cleanup_removes_only_old_marked_folders(tmp_path: Path) -> None:
    root = tmp_path / "snapshots"
    root.mkdir()
    old = root / f"{PREFIX}old"
    old.mkdir()
    (old / MARKER).touch()
    fresh = root / f"{PREFIX}fresh"
    fresh.mkdir()
    (fresh / MARKER).touch()
    unmarked = root / f"{PREFIX}not-ours"
    unmarked.mkdir()
    other = root / "keep-me"
    other.mkdir()
    long_ago = time.time() - 7200
    os.utime(old, (long_ago, long_ago))
    os.utime(unmarked, (long_ago, long_ago))
    assert remove_stale_snapshots(root, older_than_seconds=3600) == 1
    assert not old.exists() and fresh.exists() and unmarked.exists() and other.exists()


# ── Paths ────────────────────────────────────────────────────────────────────────────────────


def test_relative_paths_and_directories_are_refused(tmp_path: Path) -> None:
    with pytest.raises(UnsafePathError) as rel:
        validate_source_path("relative.db", label=LABEL)
    assert rel.value.detail_code == "not_absolute"
    with pytest.raises(UnsafePathError) as folder:
        validate_source_path(tmp_path, label=LABEL)
    assert folder.value.detail_code == "not_a_regular_file"
    with pytest.raises(UnsafePathError):
        validate_source_path(f"{tmp_path}/a\x00.db", label=LABEL)


def test_paths_cannot_escape_the_allowed_roots(tmp_path: Path) -> None:
    allowed = tmp_path / "allowed"
    allowed.mkdir()
    outside = make_db(tmp_path / "outside.db")
    link = allowed / "link.db"
    link.symlink_to(outside)
    for attempt in (link, allowed / ".." / "outside.db"):
        with pytest.raises(UnsafePathError) as err:
            validate_source_path(attempt, label=LABEL, allowed_roots=[allowed])
        assert err.value.detail_code == "outside_allowed_roots"
    inside = make_db(allowed / "inside.db")
    assert validate_source_path(inside, label=LABEL, allowed_roots=[allowed]) == inside.resolve()


def test_the_protected_path_guard_still_applies(fake_protected_root: Path) -> None:
    inside = make_db(fake_protected_root / "chat.db")
    for attempt in (inside, fake_protected_root.parent / "MESSAGES" / "chat.db"):
        with pytest.raises(UnsafePathError) as err, open_readonly(attempt, label=LABEL):
            pass
        assert err.value.detail_code == "protected_location"


def test_errors_never_include_paths_or_sqlite_text(tmp_path: Path) -> None:
    secret_dir = tmp_path / "Avery Lindqvist"
    secret_dir.mkdir()
    db = secret_dir / "garbage.db"
    db.write_bytes(os.urandom(4096))
    with pytest.raises(DatabaseCorruptError) as err, open_readonly(db, label=LABEL):
        pass
    message = str(err.value)
    assert "Avery" not in message and str(tmp_path) not in message
    assert message == "The test database is damaged or is not a SQLite database."
    assert err.value.__cause__ is None and err.value.__suppress_context__
