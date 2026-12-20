"""Local API authentication, origin policy and safe failures (docs/SECURITY.md)."""

import json
import logging
import os
import re
import stat
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from appleecho.config import Settings
from appleecho.main import create_app
from appleecho.security import (
    PUBLIC_PATHS,
    TOKEN_FILE,
    RuntimeDirError,
    SessionToken,
    bearer,
    publish_token,
    withdraw_token,
)

GOOD_ORIGIN = "http://127.0.0.1:5173"


@pytest.fixture
def app(dataset_path: Path):
    return create_app(Settings(dataset_path=dataset_path))


def auth(app) -> dict[str, str]:
    return {"Authorization": f"Bearer {app.state.session.value}"}


def client(app, host: str = "127.0.0.1") -> TestClient:
    return TestClient(app, base_url=f"http://{host}")


# ── Tokens ───────────────────────────────────────────────────────────────────────────────────


def test_tokens_are_long_random_and_unique() -> None:
    tokens = {SessionToken.generate().value for _ in range(200)}
    assert len(tokens) == 200
    assert all(len(t) >= 43 and re.fullmatch(r"[A-Za-z0-9_-]+", t) for t in tokens)


def test_token_never_prints_its_value() -> None:
    token = SessionToken.generate()
    assert token.value not in repr(token)
    assert token.value not in str(token)
    assert token.value not in f"{token}"


def test_token_comparison_rejects_empty_and_wrong_values() -> None:
    token = SessionToken.generate()
    assert token.matches(token.value)
    for wrong in (None, "", " ", token.value[:-1], token.value + "x", token.value.upper()):
        assert not token.matches(wrong)


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        ("Bearer abc", "abc"),
        ("bearer abc", "abc"),
        ("Bearer   abc  ", "abc"),
        ("Bearer", None),
        ("Bearer ", None),
        ("Basic abc", None),
        ("abc", None),
        (None, None),
    ],
)
def test_bearer_parsing(header: str | None, expected: str | None) -> None:
    assert bearer(header) == expected


def test_each_launch_has_its_own_token(dataset_path: Path) -> None:
    first = create_app(Settings(dataset_path=dataset_path))
    second = create_app(Settings(dataset_path=dataset_path))
    assert first.state.session.value != second.state.session.value


# ── Authorization ────────────────────────────────────────────────────────────────────────────


def test_authorized_requests_succeed(app) -> None:
    c = client(app)
    assert c.get("/api/dataset", headers=auth(app)).status_code == 200
    assert c.get("/api/wrapped/2026", headers=auth(app)).status_code == 200
    assert c.get("/api/data/status", headers=auth(app)).status_code == 200


def test_missing_and_wrong_tokens_get_the_same_generic_401(app) -> None:
    c = client(app)
    missing = c.get("/api/dataset")
    wrong = c.get("/api/dataset", headers={"Authorization": "Bearer not-the-token"})
    basic = c.get("/api/dataset", headers={"Authorization": "Basic dXNlcjpwYXNz"})
    for response in (missing, wrong, basic):
        assert response.status_code == 401
        assert response.json() == {"detail": "Authentication required.", "code": "auth_required"}
        assert response.headers["www-authenticate"] == 'Bearer realm="appleecho"'
    assert "not-the-token" not in wrong.text
    assert app.state.session.value not in wrong.text


def test_a_previous_launch_token_is_refused(dataset_path: Path) -> None:
    old = create_app(Settings(dataset_path=dataset_path))
    old_token = old.state.session.value
    new = create_app(Settings(dataset_path=dataset_path))  # "restart"
    response = client(new).get("/api/dataset", headers={"Authorization": f"Bearer {old_token}"})
    assert response.status_code == 401


def test_tokens_in_the_url_are_not_accepted(app) -> None:
    token = app.state.session.value
    assert client(app).get(f"/api/dataset?token={token}").status_code == 401
    assert client(app).get(f"/api/dataset?access_token={token}").status_code == 401


def test_health_is_the_only_public_route_and_reveals_nothing_personal(app) -> None:
    assert {"/api/health"} == PUBLIC_PATHS
    response = client(app).get("/api/health")
    assert response.status_code == 200
    assert set(response.json()) == {"status", "version"}


def _concrete(path: str) -> str:
    return (
        path.replace("{year}", "2026")
        .replace("{category}", "messages")
        .replace("{contact_id}", "1")
    )


def test_every_api_route_except_health_requires_the_token(app) -> None:
    c = client(app)
    # Included routers are nested in FastAPI 0.168, so enumerate operations from the schema.
    operations = [
        (method.upper(), path)
        for path, item in app.openapi()["paths"].items()
        for method in item
        if path not in PUBLIC_PATHS
    ]
    operations.append(("GET", "/api/openapi.json"))
    for method, path in operations:
        response = c.request(method, _concrete(path), json={})
        assert response.status_code == 401, (method, path)
    assert len(operations) >= 13  # every data, consent, privacy and schema route


def test_state_changes_need_the_token_and_json(app) -> None:
    c = client(app)
    body = {"mode": "synthetic"}
    assert c.put("/api/data/mode", json=body).status_code == 401
    form = c.put(
        "/api/data/mode",
        content="mode=real",
        headers={**auth(app), "Content-Type": "application/x-www-form-urlencoded"},
    )
    assert form.status_code == 415
    text = c.put(
        "/api/data/mode",
        content=json.dumps(body),
        headers={**auth(app), "Content-Type": "text/plain"},
    )
    assert text.status_code == 415
    assert c.put("/api/data/mode", json=body, headers=auth(app)).status_code == 200


# ── Origins, CORS and hosts ──────────────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    "origin",
    ["https://attacker.example", "http://localhost:3000", "http://127.0.0.1:8080", "null"],
)
def test_untrusted_origins_are_refused_even_with_a_token(app, origin: str) -> None:
    c = client(app)
    for method, path in (("GET", "/api/dataset"), ("PUT", "/api/data/mode")):
        response = c.request(
            method, path, json={"mode": "real"}, headers={**auth(app), "Origin": origin}
        )
        assert response.status_code == 403
        assert response.json()["code"] == "origin_rejected"
    # Nothing changed: the mode is still synthetic.
    assert c.get("/api/data/status", headers=auth(app)).json()["mode"] == "synthetic"


def test_the_ui_origins_are_allowed(app) -> None:
    for origin in ("http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:4173"):
        response = client(app).get("/api/dataset", headers={**auth(app), "Origin": origin})
        assert response.status_code == 200


def test_cross_site_fetch_metadata_is_refused(app) -> None:
    response = client(app).get(
        "/api/dataset", headers={**auth(app), "Sec-Fetch-Site": "cross-site"}
    )
    assert response.status_code == 403


def test_preflights_never_receive_cors_permission(app) -> None:
    c = client(app)
    preflight = {
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "authorization",
    }
    evil = c.options("/api/dataset", headers={**preflight, "Origin": "https://attacker.example"})
    ours = c.options("/api/dataset", headers={**preflight, "Origin": GOOD_ORIGIN})
    assert evil.status_code == 403
    assert ours.status_code == 401  # preflights carry no token, so they never succeed
    for response in (evil, ours, c.get("/api/dataset", headers=auth(app))):
        assert not any(h.lower().startswith("access-control-") for h in response.headers)


def test_host_validation_still_runs_first(app) -> None:
    for host in ("attacker.example", "192.168.1.20", "127.0.0.1.attacker.example"):
        assert client(app, host=host).get("/api/dataset", headers=auth(app)).status_code == 400


def test_security_headers_are_on_every_api_response(app) -> None:
    for response in (
        client(app).get("/api/health"),
        client(app).get("/api/dataset"),
        client(app).get("/api/dataset", headers=auth(app)),
    ):
        assert response.headers["cache-control"] == "no-store"
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["referrer-policy"] == "no-referrer"


# ── Safe failures and logging ────────────────────────────────────────────────────────────────


def test_unexpected_errors_are_sanitized(
    dataset_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from appleecho.api import wrapped as wrapped_route

    def boom(*_a, **_k):
        raise KeyError("Avery Lindqvist +1 202-555-0142")  # a private-looking message

    monkeypatch.setattr(wrapped_route, "compute_wrapped", boom)
    app = create_app(Settings(dataset_path=dataset_path))
    response = TestClient(app, base_url="http://127.0.0.1", raise_server_exceptions=False).get(
        "/api/wrapped/2026", headers=auth(app)
    )
    assert response.status_code == 500
    assert response.json()["code"] == "internal_error"
    assert "Avery" not in response.text and "555" not in response.text


def test_validation_errors_do_not_echo_input(app) -> None:
    response = client(app).put(
        "/api/data/mode", json={"mode": "Avery Lindqvist"}, headers=auth(app)
    )
    assert response.status_code == 422
    assert response.json()["code"] == "invalid_request"
    assert "Avery" not in response.text


def test_tokens_and_identifiers_never_reach_log_output(
    app, caplog: pytest.LogCaptureFixture
) -> None:
    token = app.state.session.value
    caplog.set_level(logging.DEBUG)
    c = client(app)
    c.get("/api/dataset", headers={"Authorization": f"Bearer {token}x"})
    c.get("/api/dataset", headers={**auth(app), "Origin": "https://attacker.example"})
    logging.getLogger("uvicorn.access").info(
        '%s - "%s %s HTTP/%s" %d', "127.0.0.1:5", "GET", f"/x?t={token}", "1.1", 200
    )
    logging.getLogger("appleecho.test").warning("token %s for ada@example.com", token)
    try:
        raise ValueError(f"leak {token} +1 (202) 555-0142")
    except ValueError:
        logging.getLogger("appleecho.test").exception("failed")
    text = caplog.text + "".join(r.getMessage() for r in caplog.records)
    assert caplog.records, "the test must have captured records"
    assert token not in text
    assert "ada@example.com" not in text
    assert "555-0142" not in text
    assert "message withheld" in text  # the traceback kept its frames, not its message


# ── Bootstrap file ───────────────────────────────────────────────────────────────────────────


def test_token_file_is_private_and_withdrawn_at_shutdown(tmp_path: Path) -> None:
    token = SessionToken.generate()
    runtime = tmp_path / "run"
    path = publish_token(token, runtime, port=8787)
    assert stat.S_IMODE(runtime.stat().st_mode) == 0o700
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    payload = json.loads(path.read_text())
    assert payload["token"] == token.value and payload["pid"] == os.getpid()
    other = SessionToken.generate()
    withdraw_token(other, runtime)  # not ours: left alone
    assert path.exists()
    withdraw_token(token, runtime)
    assert not path.exists()


def test_a_loose_runtime_folder_is_tightened(tmp_path: Path) -> None:
    runtime = tmp_path / "run"
    runtime.mkdir(mode=0o755)
    runtime.chmod(0o755)
    publish_token(SessionToken.generate(), runtime, port=1)
    assert stat.S_IMODE(runtime.stat().st_mode) == 0o700


def test_a_symlinked_runtime_folder_is_refused(tmp_path: Path) -> None:
    real = tmp_path / "elsewhere"
    real.mkdir()
    link = tmp_path / "run"
    link.symlink_to(real)
    with pytest.raises(RuntimeDirError):
        publish_token(SessionToken.generate(), link, port=1)
    assert not (real / TOKEN_FILE).exists()


def test_lifespan_publishes_then_removes_the_token(dataset_path: Path, tmp_path: Path) -> None:
    runtime = tmp_path / "run"
    app = create_app(Settings(dataset_path=dataset_path, runtime_dir=runtime))
    with TestClient(app, base_url="http://127.0.0.1"):
        payload = json.loads((runtime / TOKEN_FILE).read_text())
        assert payload["token"] == app.state.session.value
    assert not (runtime / TOKEN_FILE).exists()
