from pathlib import Path

import pytest

from appleecho.privacy import ProtectedPathError, ensure_not_protected, is_protected
from appleecho.store import open_store
from appleecho.synthetic import SyntheticDataset, write_dataset


@pytest.mark.parametrize(
    "path",
    [
        "~/Library/Messages/chat.db",
        "~/Library/Messages/chat.db-wal",
        "~/Library/Messages",
        "~/library/messages/CHAT.DB",  # APFS is case-insensitive by default
        "~/Library/Messages/../Messages/chat.db",
        "~/Library/Application Support/CallHistoryDB/CallHistory.storedata",
        "~/Library/Application Support/AddressBook/Sources/X/AddressBook-v22.abcddb",
    ],
)
def test_apple_locations_are_protected(path: str) -> None:
    # Lexical check only: these paths are never touched on disk.
    assert is_protected(path)


def test_relative_paths_resolve_against_the_working_directory(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.chdir(Path.home())
    assert is_protected("Library/Messages/chat.db")


def test_lookalike_paths_are_allowed(fake_protected_root: Path) -> None:
    sibling = fake_protected_root.parent / "MessagesArchive" / "notes.db"
    assert not is_protected(sibling)
    assert is_protected(fake_protected_root / "chat.db")


def test_symlinks_into_a_protected_location_are_caught(
    tmp_path: Path, fake_protected_root: Path
) -> None:
    target = fake_protected_root / "chat.db"
    target.write_bytes(b"")
    link = tmp_path / "innocent-looking.db"
    link.symlink_to(target)
    assert is_protected(link)


def test_ensure_not_protected_raises_with_guidance() -> None:
    with pytest.raises(ProtectedPathError, match="explicit authorization"):
        ensure_not_protected("~/Library/Messages/chat.db")


def test_store_refuses_protected_locations(fake_protected_root: Path) -> None:
    with pytest.raises(ProtectedPathError), open_store(fake_protected_root / "chat.db"):
        pass
    assert not (fake_protected_root / "chat.db").exists()


def test_synthetic_writer_can_never_overwrite_apple_data(
    dataset: SyntheticDataset, fake_protected_root: Path
) -> None:
    target = fake_protected_root / "chat.db"
    with pytest.raises(ProtectedPathError):
        write_dataset(dataset, target, overwrite=True)
    assert list(fake_protected_root.iterdir()) == []
