"""Consent, simulation, mode and privacy endpoints, end to end through the authenticated API."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from appleecho.config import Settings
from appleecho.consent import EXPLANATION_VERSION
from appleecho.main import create_app
from appleecho.providers import DataCategory


@pytest.fixture
def c(dataset_path: Path) -> TestClient:
    app = create_app(Settings(dataset_path=dataset_path))
    return TestClient(
        app,
        base_url="http://127.0.0.1",
        headers={"Authorization": f"Bearer {app.state.session.value}"},
    )


def consent(c: TestClient, category: str, enabled: bool = True, **extra: object):
    body = {"enabled": enabled, "acknowledged": True, "explanation_version": EXPLANATION_VERSION}
    return c.put(f"/api/data/consent/{category}", json={**body, **extra})


def test_status_defaults_are_safe(c: TestClient) -> None:
    status = c.get("/api/data/status").json()
    assert status["mode"] == "synthetic"
    assert status["records_available"] is True
    assert status["real_data_extraction_enabled"] is False
    assert status["simulate_permissions"] is True
    assert status["onboarding_completed"] is False
    assert not any(v["enabled"] for v in status["consent"].values())
    assert status["consent"]["message_content"]["enabled"] is False
    assert status["synthetic_preview"] == {"disabled": [], "text_analytics": False}


def test_every_source_is_explained(c: TestClient) -> None:
    sources = {s["category"]: s for s in c.get("/api/data/sources").json()}
    assert set(sources) == set(DataCategory)
    for s in sources.values():
        for key in ("accesses", "why", "features", "os_permission_note", "processing", "storage",
                    "revoke", "delete"):  # fmt: skip
            assert s[key], (s["category"], key)
        assert s["default_enabled"] is False
    assert sources["messages"]["needs_message_content"] is False  # metadata needs no bodies
    assert sources["message_content"]["needs_message_content"] is True
    assert sources["contacts"]["os_permission"] == "contacts"
    assert "does not give AppleEcho permission" in sources["messages"]["os_permission_note"]


def test_consent_must_be_explicit_and_current(c: TestClient) -> None:
    no_ack = c.put("/api/data/consent/messages", json={"enabled": True})
    old = consent(c, "messages", explanation_version=EXPLANATION_VERSION - 1)
    assert no_ack.status_code == old.status_code == 409
    assert no_ack.json()["code"] == "explanation_not_acknowledged"
    ok = consent(c, "messages")
    assert ok.status_code == 200
    entry = ok.json()["consent"]["messages"]
    assert entry["enabled"] is True and entry["explanation_version"] == EXPLANATION_VERSION
    assert entry["granted_utc"]


def test_content_consent_needs_messages_and_is_revoked_with_it(c: TestClient) -> None:
    assert consent(c, "message_content").json()["code"] == "requires_messages"
    consent(c, "messages")
    assert consent(c, "message_content").json()["consent"]["message_content"]["enabled"] is True
    after = c.put("/api/data/consent/messages", json={"enabled": False}).json()
    assert after["consent"]["messages"]["enabled"] is False
    assert after["consent"]["message_content"]["enabled"] is False


def test_real_mode_reports_unavailable_instead_of_synthetic_numbers(c: TestClient) -> None:
    before = c.get("/api/data/status").json()["generation"]
    c.put("/api/data/mode", json={"mode": "real"})
    status = c.get("/api/data/status").json()
    assert status["mode"] == "real" and status["records_available"] is False
    assert status["generation"] != before
    for path in ("/api/wrapped/2026", "/api/dataset", "/api/privacy/contacts"):
        response = c.get(path)
        assert response.status_code == 409, path
        assert response.json()["code"] == "real_data_unavailable"


def test_permission_denied_and_missing_sources_are_reported(c: TestClient) -> None:
    c.put("/api/data/mode", json={"mode": "real"})
    consent(c, "facetime")
    consent(c, "phone")
    c.put("/api/data/simulation/facetime", json={"condition": "denied"})
    c.put("/api/data/simulation/phone", json={"condition": "source_missing"})
    sources = {s["category"]: s for s in c.get("/api/data/status").json()["sources"]}
    assert sources["facetime"]["status"] == "permission_denied"
    assert (
        sources["phone"]["status"] == "unavailable"
        and sources["phone"]["reason"] == "source_missing"
    )
    assert sources["contacts"]["status"] == "disabled"  # granting one source grants nothing else


def test_revoke_all_returns_to_synthetic(c: TestClient) -> None:
    consent(c, "messages")
    c.put("/api/data/mode", json={"mode": "real"})
    status = c.post("/api/data/consent/revoke-all", json={}).json()
    assert status["mode"] == "synthetic"
    assert not any(v["enabled"] for v in status["consent"].values())
    assert c.get("/api/wrapped/2026").status_code == 200


def test_simulated_onboarding_round_trip(c: TestClient) -> None:
    assert c.put("/api/data/onboarding", json={"completed": True}).json()["onboarding_completed"]


def test_clear_generated_data_empties_the_cache(c: TestClient) -> None:
    first = c.get("/api/wrapped/2026").json()["provenance"]["generation"]
    result = c.post("/api/data/clear", json={}).json()
    assert result["cleared"]["cached_results"] == 1
    second = c.get("/api/wrapped/2026").json()["provenance"]["generation"]
    assert second != first
    assert c.get("/api/dataset").status_code == 200  # the synthetic dataset itself is kept


def test_synthetic_preview_makes_scenes_lose_their_data(c: TestClient) -> None:
    c.put("/api/data/synthetic-preview", json={"disabled": ["facetime", "contacts"]})
    body = c.get("/api/wrapped/2026").json()
    assert body["metrics"]["facetime"] is None
    assert body["coverage"]["unavailable"]["facetime.duration"] == "disabled"
    assert all(p["display_name"] is None for p in body["metrics"]["people"]["top"])
    codes = {n["code"] for n in body["coverage"]["notices"]}
    assert {"facetime_unavailable", "contact_names_unavailable"} <= codes


def test_text_analytics_preview_computes_text_metrics(c: TestClient) -> None:
    assert c.get("/api/wrapped/2026").json()["metrics"]["text"] is None
    c.put("/api/data/synthetic-preview", json={"disabled": [], "text_analytics": True})
    body = c.get("/api/wrapped/2026").json()
    assert body["metrics"]["text"]["median_sent_length"] > 0
    assert body["coverage"]["text_analytics_enabled"] is True
    statuses = {x["id"]: x["status"] for x in body["metrics"]["archetype"]["candidates"]}
    assert statuses["storyteller"] != "needs_text_consent"


def test_contact_rules_change_what_the_api_sends(c: TestClient) -> None:
    top = c.get("/api/wrapped/2026").json()["metrics"]["people"]["top"]
    first, second = top[0]["contact_id"], top[1]["contact_id"]
    c.put(f"/api/privacy/contacts/{first}", json={"rule": "hide_name"})
    c.put(f"/api/privacy/contacts/{second}", json={"rule": "hide_identity"})
    people = c.get("/api/wrapped/2026").json()["metrics"]["people"]["top"]
    assert people[0]["display_name"] is None and people[0]["visibility"] == "name_hidden"
    assert people[0]["contact_id"] == first  # a hidden name keeps a consistent label
    assert people[1]["contact_id"] is None and people[1]["visibility"] == "identity_hidden"
    assert people[1]["busiest_month"] is None  # identifying details withheld
    listing = c.get("/api/privacy/contacts").json()
    rules = {e["contact_id"]: e["rule"] for e in listing["contacts"]}
    assert rules[first] == "hide_name" and rules[second] == "hide_identity"
    c.put(f"/api/privacy/contacts/{first}", json={"rule": "none"})
    assert c.get("/api/wrapped/2026").json()["metrics"]["people"]["top"][0]["display_name"]


def test_simulation_can_be_turned_off(dataset_path: Path) -> None:
    app = create_app(Settings(dataset_path=dataset_path, simulate_permissions=False))
    c = TestClient(
        app,
        base_url="http://127.0.0.1",
        headers={"Authorization": f"Bearer {app.state.session.value}"},
    )
    response = c.put("/api/data/simulation/messages", json={"condition": "granted"})
    assert response.status_code == 403
    assert c.get("/api/data/status").json()["simulated_conditions"] is None
