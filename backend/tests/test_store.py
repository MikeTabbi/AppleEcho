import sqlite3
from pathlib import Path

import pytest

from appleecho.store import SCHEMA_VERSION, open_store
from appleecho.synthetic import SyntheticDataset, write_dataset
from appleecho.synthetic.__main__ import main as synthetic_cli


def test_written_store_round_trips(dataset: SyntheticDataset, dataset_path: Path) -> None:
    with open_store(dataset_path) as conn:
        count = lambda table: conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]  # noqa: E731,S608
        assert count("contacts") == len(dataset.contacts)
        assert count("conversations") == len(dataset.conversations)
        assert count("messages") == len(dataset.messages)
        assert count("calls") == len(dataset.calls)
        assert count("handles") == len(dataset.contacts) + sum(
            1 for c in dataset.contacts if c.email
        )
        assert conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
        meta = dict(conn.execute("SELECT key, value FROM dataset_meta").fetchall())
    assert meta["source"] == "synthetic"
    assert meta["schema_version"] == str(SCHEMA_VERSION)
    assert meta["fingerprint"] == dataset.fingerprint()


def test_stores_open_read_only_by_default(dataset_path: Path) -> None:
    with (
        open_store(dataset_path) as conn,
        pytest.raises(sqlite3.OperationalError, match="readonly"),
    ):
        conn.execute("DELETE FROM messages")


def test_writer_will_not_silently_overwrite(dataset: SyntheticDataset, dataset_path: Path) -> None:
    with pytest.raises(FileExistsError):
        write_dataset(dataset, dataset_path)


def test_writer_leaves_no_partial_file_behind(dataset: SyntheticDataset, tmp_path: Path) -> None:
    write_dataset(dataset, tmp_path / "out.db")
    assert sorted(p.name for p in tmp_path.iterdir()) == ["out.db"]


def test_cli_generates_a_dataset(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    out = tmp_path / "cli.db"
    assert synthetic_cli(["--out", str(out), "--years", "2026", "--seed", "11"]) == 0
    assert out.is_file()
    assert "fingerprint" in capsys.readouterr().out
