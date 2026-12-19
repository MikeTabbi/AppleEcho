from pathlib import Path

import pytest

from appleecho.synthetic import GeneratorConfig, SyntheticDataset, generate, write_dataset


@pytest.fixture(scope="session")
def dataset() -> SyntheticDataset:
    """The default synthetic dataset, generated once per test session."""
    return generate(GeneratorConfig())


@pytest.fixture(scope="session")
def dataset_path(tmp_path_factory: pytest.TempPathFactory, dataset: SyntheticDataset) -> Path:
    path = tmp_path_factory.mktemp("store") / "synthetic.db"
    return write_dataset(dataset, path)


@pytest.fixture
def fake_protected_root(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Swap the protected locations for a temporary folder.

    Behavioural tests (writing, opening, symlinks) use this so that even a broken guard could
    never touch Apple's real databases.
    """
    from appleecho.privacy import guards

    root = tmp_path / "Library" / "Messages"
    root.mkdir(parents=True)
    monkeypatch.setattr(guards, "PROTECTED_LOCATIONS", (root,))
    return root
