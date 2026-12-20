from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from appleecho.config import Settings
from appleecho.main import create_app
from appleecho.privacy import ProtectedPathError
from appleecho.server import NonLoopbackHostError, ensure_loopback
from appleecho.synthetic import SyntheticDataset


def client_for(dataset_path: Path, host: str = "127.0.0.1", *, auth: bool = True) -> TestClient:
    """A client for a fresh app. ``auth`` sends this launch's session token, as the UI does."""
    app = create_app(Settings(dataset_path=dataset_path))
    headers = {"Authorization": f"Bearer {app.state.session.value}"} if auth else {}
    return TestClient(app, base_url=f"http://{host}", headers=headers)


def test_health(tmp_path: Path) -> None:
    response = client_for(tmp_path / "none.db").get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


@pytest.mark.parametrize("host", ["attacker.example", "192.168.1.20"])
def test_untrusted_host_headers_are_rejected(tmp_path: Path, host: str) -> None:
    # Defends against DNS rebinding: a web page must not be able to read the local API.
    assert client_for(tmp_path / "none.db", host=host).get("/api/health").status_code == 400


def test_dataset_reports_synthetic_provenance(
    dataset: SyntheticDataset, dataset_path: Path
) -> None:
    body = client_for(dataset_path).get("/api/dataset").json()
    assert body["source"] == "synthetic"
    assert body["is_synthetic"] is True
    assert body["fingerprint"] == dataset.fingerprint()
    assert body["years"] == [2025, 2026]
    assert body["counts"]["messages"] == len(dataset.messages)
    assert body["counts"]["calls"] == len(dataset.calls)
    assert body["counts"]["group_conversations"] == dataset.config.group_count
    assert body["first_event_local"].startswith("2025-01-01")
    assert body["last_event_local"].startswith("2026-12-31")


def test_missing_dataset_returns_503_with_a_hint(tmp_path: Path) -> None:
    response = client_for(tmp_path / "missing.db").get("/api/dataset")
    assert response.status_code == 503
    assert "make synth" in response.json()["detail"]


def test_app_refuses_an_apple_database_as_its_dataset() -> None:
    # create_app checks the path before anything touches it.
    with pytest.raises(ProtectedPathError):
        create_app(Settings(dataset_path=Path("~/Library/Messages/chat.db").expanduser()))


def test_interactive_docs_are_off_but_the_schema_is_local(tmp_path: Path) -> None:
    client = client_for(tmp_path / "none.db")
    assert client.get("/api/docs").status_code == 404
    assert client.get("/api/openapi.json").status_code == 200
    # The schema describes the API, so it sits behind the token like everything but health.
    assert client_for(tmp_path / "none.db", auth=False).get("/api/openapi.json").status_code == 401


def test_server_binds_to_loopback_only() -> None:
    assert ensure_loopback("127.0.0.1") == "127.0.0.1"
    for host in ("0.0.0.0", "192.168.1.20", "::"):  # noqa: S104 - asserting these are refused
        with pytest.raises(NonLoopbackHostError):
            ensure_loopback(host)


def test_wrapped_endpoint_serves_computed_metrics(dataset_path: Path) -> None:
    body = client_for(dataset_path).get("/api/wrapped/2026").json()
    assert body["year"] == 2026
    assert body["provenance"]["is_synthetic"] is True
    assert body["metrics"]["messages"]["total"] == 17_809
    assert body["metrics"]["archetype"]["winner"] == "facetimer"
    assert len(body["metrics"]["activity"]["by_hour"]) == 24


def test_wrapped_endpoint_404s_for_a_year_without_events(dataset_path: Path) -> None:
    response = client_for(dataset_path).get("/api/wrapped/2019")
    assert response.status_code == 404


def test_wrapped_endpoint_rejects_nonsense_years(dataset_path: Path) -> None:
    assert client_for(dataset_path).get("/api/wrapped/12").status_code == 422


def test_wrapped_endpoint_needs_a_dataset(tmp_path: Path) -> None:
    assert client_for(tmp_path / "missing.db").get("/api/wrapped/2026").status_code == 503
