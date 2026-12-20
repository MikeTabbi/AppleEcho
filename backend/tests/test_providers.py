"""Data providers, the data service, mode separation and cache invalidation."""

import builtins
import os
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path

import pytest

from appleecho.config import Settings
from appleecho.consent import EXPLANATION_VERSION, CategoryConsent
from appleecho.providers import (
    REAL_DATA_EXTRACTION_ENABLED,
    AppleCallHistoryDataProvider,
    AppleContactsDataProvider,
    AppleMessagesDataProvider,
    Completeness,
    DataCategory,
    DataMode,
    DataModeMismatchError,
    DataProvider,
    Probe,
    SourceNotImplementedError,
    SourceStatus,
    SourceUnavailableError,
    SyntheticDataProvider,
    apple_providers,
)
from appleecho.providers import apple as apple_module
from appleecho.service import DataService
from appleecho.store import open_store, schema_sql

APPLE = (AppleMessagesDataProvider, AppleCallHistoryDataProvider, AppleContactsDataProvider)


def current_consent() -> CategoryConsent:
    """Consent given to the explanation the API currently shows."""
    return CategoryConsent(
        enabled=True,
        granted_utc="2026-12-19T00:00:00+00:00",
        explanation_version=EXPLANATION_VERSION,
    )


def test_the_phase_gate_is_closed() -> None:
    # Tripwire: opening it is a Phase 3 decision that needs the owner's recorded authorization.
    assert REAL_DATA_EXTRACTION_ENABLED is False


def test_apple_providers_cover_every_category_exactly_once() -> None:
    seen = [c for p in apple_providers() for c in p.categories]
    assert sorted(seen) == sorted(DataCategory)
    assert all(p.mode is DataMode.REAL and not p.implemented for p in apple_providers())


@pytest.mark.parametrize("cls", APPLE)
def test_apple_placeholders_touch_nothing(
    cls: type[DataProvider], monkeypatch: pytest.MonkeyPatch
) -> None:
    """Every method runs with all file, database and process access made to fail loudly."""

    def forbidden(*_a: object, **_k: object) -> None:
        raise AssertionError("an Apple placeholder tried to access the system")

    for target, name in (
        (builtins, "open"),
        (os, "stat"),
        (os, "lstat"),
        (os, "listdir"),
        (os, "scandir"),
        (os, "open"),
        (sqlite3, "connect"),
        (Path, "exists"),
        (Path, "is_file"),
        (Path, "stat"),
        (Path, "open"),
        (Path, "iterdir"),
    ):
        monkeypatch.setattr(target, name, forbidden)
    provider = cls()
    probes = provider.probe()
    assert set(probes) == set(provider.categories)
    assert all(p.status is SourceStatus.NOT_IMPLEMENTED for p in probes.values())
    assert all(p.completeness is Completeness.UNKNOWN for p in probes.values())
    assert provider.fingerprint() is None
    with pytest.raises(SourceNotImplementedError):
        provider.open_records()


def test_apple_module_names_no_apple_paths() -> None:
    source = Path(apple_module.__file__).read_text()
    for fragment in ("Library/Messages", "CallHistoryDB", "AddressBook", "chat.db", ".storedata"):
        assert fragment not in source


def test_synthetic_provider_serves_the_synthetic_store(dataset_path: Path) -> None:
    provider = SyntheticDataProvider(dataset_path)
    assert {p.status for p in provider.probe().values()} == {SourceStatus.AVAILABLE}
    assert provider.fingerprint()
    with provider.open_records() as conn:
        assert conn.execute("SELECT COUNT(*) FROM messages").fetchone()[0] > 0
        with pytest.raises(sqlite3.OperationalError):
            conn.execute("DELETE FROM messages")  # read-only connection


def test_synthetic_provider_reports_a_missing_dataset(tmp_path: Path) -> None:
    provider = SyntheticDataProvider(tmp_path / "missing.db")
    assert {p.reason for p in provider.probe().values()} == {"dataset_missing"}
    with pytest.raises(SourceUnavailableError):
        provider.open_records().__enter__()


def _store(path: Path, source: str) -> Path:
    conn = sqlite3.connect(path)
    conn.executescript(schema_sql())
    conn.executemany(
        "INSERT INTO dataset_meta VALUES (?, ?)",
        [("source", source), ("timezone", "UTC"), ("years", "[2026]"), ("schema_version", "1")],
    )
    conn.commit()
    conn.close()
    return path


def test_a_real_store_is_never_served_as_synthetic(tmp_path: Path) -> None:
    provider = SyntheticDataProvider(_store(tmp_path / "real.db", "apple-local"))
    assert {p.reason for p in provider.probe().values()} == {"data_mode_mismatch"}
    with pytest.raises(DataModeMismatchError), provider.open_records():
        pass


# ── The data service ─────────────────────────────────────────────────────────────────────────


def service_for(dataset_path: Path, **kwargs: object) -> DataService:
    return DataService(Settings(dataset_path=dataset_path), **kwargs)  # type: ignore[arg-type]


def test_synthetic_mode_is_the_default(dataset_path: Path) -> None:
    active = service_for(dataset_path).active()
    assert active.mode is DataMode.SYNTHETIC
    assert isinstance(active.provider, SyntheticDataProvider)
    assert DataCategory.MESSAGE_CONTENT not in active.usable  # content analytics off by default
    assert active.completeness is Completeness.COMPLETE


def test_real_mode_never_falls_back_to_synthetic_data(dataset_path: Path) -> None:
    svc = service_for(dataset_path)
    svc.update(lambda s: s.model_copy(update={"mode": DataMode.REAL}))
    active = svc.active()
    assert active.mode is DataMode.REAL
    assert active.provider is None
    assert active.blocked_reason == "no_usable_sources"
    assert {s.status for s in active.sources} == {SourceStatus.DISABLED}  # nothing consented


def test_consented_real_sources_still_stop_at_the_phase_gate(dataset_path: Path) -> None:
    svc = service_for(dataset_path)

    def grant(state):
        state.mode = DataMode.REAL
        for c in DataCategory:
            state.consent[c] = current_consent()
            state.simulated_conditions[c] = "granted"
        return state

    svc.update(grant)
    active = svc.active()
    assert {s.status for s in active.sources} == {SourceStatus.NOT_IMPLEMENTED}
    assert active.provider is None


class _FakeReal(DataProvider):
    """A test double for a future real provider: its store is labelled by ``source``."""

    id = "test.real"
    mode = DataMode.REAL
    categories = frozenset(DataCategory)
    implemented = True

    def __init__(self, path: Path) -> None:
        self.path = path

    def probe(self) -> dict[DataCategory, Probe]:
        return dict.fromkeys(
            self.categories, Probe(SourceStatus.AVAILABLE, "ok", Completeness.UNKNOWN)
        )

    @contextmanager
    def open_records(self) -> Iterator[sqlite3.Connection]:
        with open_store(self.path) as conn:
            if (
                conn.execute("SELECT value FROM dataset_meta WHERE key='source'").fetchone()[0]
                != "apple-local"
            ):
                raise DataModeMismatchError("not real")
            yield conn

    def fingerprint(self) -> str | None:
        return "fake"


def _grant_all(state):
    state.mode = DataMode.REAL
    for c in DataCategory:
        state.consent[c] = current_consent()
        state.simulated_conditions[c] = "granted"
    return state


def test_even_an_implemented_real_provider_is_blocked_while_the_gate_is_closed(
    dataset_path: Path, tmp_path: Path
) -> None:
    fake = _FakeReal(_store(tmp_path / "real.db", "apple-local"))
    svc = service_for(dataset_path, real_sources=[fake], real_store=fake)
    svc.update(_grant_all)
    active = svc.active()
    assert active.usable == frozenset(DataCategory)
    assert active.provider is None and active.blocked_reason == "phase_3_not_authorized"


def test_with_the_gate_open_real_records_come_only_from_the_real_store(
    dataset_path: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import appleecho.service as service_module

    monkeypatch.setattr(service_module, "REAL_DATA_EXTRACTION_ENABLED", True)
    fake = _FakeReal(_store(tmp_path / "real.db", "apple-local"))
    svc = service_for(dataset_path, real_sources=[fake], real_store=fake)
    svc.update(_grant_all)
    active = svc.active()
    assert active.provider is fake
    assert active.completeness is Completeness.UNKNOWN  # real data never claims completeness
    # A "real" store that is actually synthetic is refused: no mixing by mislabelling.
    mislabelled = _FakeReal(_store(tmp_path / "synthetic-in-disguise.db", "synthetic"))
    with pytest.raises(DataModeMismatchError), mislabelled.open_records():
        pass


def test_providers_must_declare_the_right_mode(dataset_path: Path) -> None:
    with pytest.raises(ValueError):
        service_for(dataset_path, real_sources=[SyntheticDataProvider(dataset_path)])
    with pytest.raises(ValueError):
        service_for(dataset_path, real_store=SyntheticDataProvider(dataset_path))


@pytest.mark.parametrize(
    ("condition", "status"),
    [
        ("denied", SourceStatus.PERMISSION_DENIED),
        ("not_determined", SourceStatus.UNAVAILABLE),
        ("source_missing", SourceStatus.UNAVAILABLE),
        ("source_error", SourceStatus.ERROR),
        ("granted", SourceStatus.NOT_IMPLEMENTED),
    ],
)
def test_simulated_conditions_map_to_source_states(
    dataset_path: Path, condition: str, status: SourceStatus
) -> None:
    svc = service_for(dataset_path)

    def change(state):
        state.mode = DataMode.REAL
        state.consent[DataCategory.FACETIME] = current_consent()
        state.simulated_conditions[DataCategory.FACETIME] = condition
        return state

    svc.update(change)
    facetime = next(s for s in svc.active().sources if s.category is DataCategory.FACETIME)
    assert facetime.status is status
    assert facetime.simulated is True


def test_content_needs_messages_even_if_consented(dataset_path: Path) -> None:
    svc = service_for(dataset_path)

    def change(state):
        state.mode = DataMode.REAL
        state.consent[DataCategory.MESSAGE_CONTENT] = current_consent()
        state.simulated_conditions[DataCategory.MESSAGE_CONTENT] = "granted"
        return state

    svc.update(change)
    content = next(s for s in svc.active().sources if s.category is DataCategory.MESSAGE_CONTENT)
    assert content.status is SourceStatus.DISABLED and content.reason == "requires_messages"


def test_synthetic_preview_switches_categories_off(dataset_path: Path) -> None:
    svc = service_for(dataset_path)

    def change(state):
        state.synthetic_preview.disabled = [DataCategory.FACETIME, DataCategory.CONTACTS]
        return state

    svc.update(change)
    active = svc.active()
    assert DataCategory.FACETIME not in active.usable
    assert DataCategory.CONTACTS not in active.usable
    assert DataCategory.MESSAGES in active.usable


def test_any_change_gives_a_new_generation_and_empties_the_cache(dataset_path: Path) -> None:
    svc = service_for(dataset_path)
    first = svc.active().generation
    assert svc.active().generation == first  # stable while nothing changes
    svc.remember((first, 2026), object())
    assert svc.cached((first, 2026)) is not None

    def preview(state):
        state.synthetic_preview.disabled = [DataCategory.PHONE]
        return state

    svc.update(preview)
    second = svc.active().generation
    assert second != first
    assert svc.cached((first, 2026)) is None

    svc.remember((second, 2026), object())
    assert svc.clear_cache() == 1
    assert svc.active().generation != second  # cleared caches also move the generation

    def rule(state):
        state.contact_rules = {DataMode.SYNTHETIC: {1: "hide_name"}}
        return state

    before = svc.active().generation
    svc.update(rule)
    assert svc.active().generation != before


def test_contact_rules_are_kept_per_mode(dataset_path: Path) -> None:
    svc = service_for(dataset_path)

    def rule(state):
        state.contact_rules = {DataMode.SYNTHETIC: {3: "exclude_all"}}
        return state

    svc.update(rule)
    assert svc.active().contact_rules == {3: "exclude_all"}
    svc.update(lambda s: s.model_copy(update={"mode": DataMode.REAL}))
    assert svc.active().contact_rules == {}


def test_state_persists_privately_and_fails_closed(dataset_path: Path, tmp_path: Path) -> None:
    state_dir = tmp_path / "state"
    settings = Settings(dataset_path=dataset_path, state_dir=state_dir)
    svc = DataService(settings)
    svc.update(lambda s: s.model_copy(update={"onboarding_completed": True}))
    path = state_dir / "state.json"
    assert oct(path.stat().st_mode & 0o777) == "0o600"
    assert oct(state_dir.stat().st_mode & 0o777) == "0o700"
    assert DataService(settings).state.onboarding_completed is True

    path.write_text('{"version": 1, "mode": "real", "consent": "everything"}')
    reloaded = DataService(settings)
    assert reloaded.state.mode is DataMode.SYNTHETIC  # an invalid file never grants anything
    assert reloaded.store.load_error == "state_unreadable"
    assert not any(c.enabled for c in reloaded.state.consent.values())


def test_the_clock_is_injectable(dataset_path: Path) -> None:
    fixed = datetime(2026, 6, 1, tzinfo=UTC)
    assert service_for(dataset_path, clock=lambda: fixed).clock() == fixed


def test_consent_given_to_an_older_explanation_no_longer_counts(dataset_path: Path) -> None:
    svc = service_for(dataset_path)

    def change(state):
        state.mode = DataMode.REAL
        state.consent[DataCategory.FACETIME] = CategoryConsent(
            enabled=True, granted_utc="2026-01-01T00:00:00+00:00", explanation_version=0
        )
        state.consent[DataCategory.PHONE] = CategoryConsent(enabled=True)  # no version at all
        state.simulated_conditions[DataCategory.FACETIME] = "granted"
        state.simulated_conditions[DataCategory.PHONE] = "granted"
        return state

    svc.update(change)
    by = {s.category: s for s in svc.active().sources}
    for category in (DataCategory.FACETIME, DataCategory.PHONE):
        assert by[category].status is SourceStatus.DISABLED
        assert by[category].reason == "consent_outdated"
        assert by[category].consented is False
