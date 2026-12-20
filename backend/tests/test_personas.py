"""Persona fixtures for the Design Lab gallery: each one earned by the real archetype rules."""

import json
from pathlib import Path

import pytest

from appleecho.metrics.archetypes import RULES
from appleecho.synthetic.export_fixtures import PERSONA_FILE
from appleecho.synthetic.personas import PERSONAS, persona_fixtures, persona_wrapped


def test_there_is_one_persona_per_archetype() -> None:
    assert sorted(p.id for p in PERSONAS) == sorted(r.id for r in RULES)


@pytest.mark.parametrize("persona", PERSONAS, ids=lambda p: p.id)
def test_each_persona_wins_its_own_archetype(persona, tmp_path: Path) -> None:
    result = persona_wrapped(persona, tmp_path)
    archetype = result.metrics.archetype
    assert archetype.winner == persona.id
    winner = next(c for c in archetype.candidates if c.id == persona.id)
    assert winner.status == "eligible" and winner.strength is not None and winner.strength >= 1.2
    assert result.provenance.is_synthetic
    # Text-based archetypes are classified only with message-content analytics on.
    assert result.coverage.text_analytics_enabled is persona.text
    if not persona.text:
        statuses = {c.id: c.status for c in archetype.candidates}
        assert {statuses[i] for i in ("storyteller", "minimalist", "comedian")} == {
            "needs_text_consent"
        }


def test_persona_stores_are_deterministic(tmp_path: Path) -> None:
    (tmp_path / "a").mkdir()
    (tmp_path / "b").mkdir()
    assert persona_wrapped(PERSONAS[0], tmp_path / "a") == persona_wrapped(
        PERSONAS[0], tmp_path / "b"
    )


def test_the_gallery_fixture_matches_the_pipeline(tmp_path: Path) -> None:
    assert json.loads(PERSONA_FILE.read_text()) == persona_fixtures(tmp_path)
