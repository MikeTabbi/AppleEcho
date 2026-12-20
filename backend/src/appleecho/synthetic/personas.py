"""Deterministic persona stores: one small synthetic year per communication personality.

The main synthetic dataset makes The FaceTimer win in both years, and it is not changed to force
other results. Each persona here is a separate, fictional year shaped so that one archetype rule
clearly wins. The fixtures are produced by running the real metric pipeline
(``compute_wrapped``) over these stores, so every classification in the Design Lab gallery is
earned by the rules, not written by hand.

Text personas (Storyteller, Minimalist, Comedian) are analysed with message-content analytics on,
as they would be only after the user turns it on. Their fixtures say so.
"""

import json
import random
import sqlite3
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from appleecho.metrics.wrapped import AnalysisScope, WrappedInput, compute_wrapped
from appleecho.privacy import ensure_not_protected
from appleecho.providers import DataCategory
from appleecho.store import SCHEMA_VERSION, schema_sql
from appleecho.synthetic import fixtures

YEAR = 2026
TIMEZONE = "America/New_York"
#: The fixtures' "today", so they never change with the calendar.
FIXTURE_AS_OF = date(2026, 12, 19)

_DAY = tuple(range(9, 21))  # 09:00 to 20:59
_NIGHT = (22, 23, 0, 1, 2)

_SHORT = (
    "ok",
    "yes",
    "sure",
    "on it",
    "see you",
    "done",
    "cool",
    "nice",
    "omw",
    "k",
    "yep",
    "same",
)
_CHATTY = (
    "sounds good, see you at seven", "that place was great last time", "can you send the address?",
    "running a little late but close", "did you finish the book yet?", "let's plan the weekend",
    "how was the interview today?", "I'll bring dessert this time",
)  # fmt: skip
_LAUGHS = (
    "haha that's amazing", "lol no way you did that", "hahaha I can't believe it",
    "this is hilarious 😂", "lol okay that got me", "haha stop, I'm crying",
)  # fmt: skip


def _story(rng: random.Random) -> str:
    return " ".join(rng.sample(fixtures.STORY_SENTENCES, rng.randint(2, 3)))


@dataclass(frozen=True, slots=True)
class Persona:
    id: str
    contacts: int
    weights: tuple[float, ...] | None  # per-contact message weights; None means even
    hours: tuple[int, ...]
    night_weight: float  # chance an exchange starts in the night hours instead
    follow_up: float  # chance my turn has a follow-up 2+ minutes later, before a reply
    facetime_calls: int
    facetime_minutes: tuple[int, int]
    body: Callable[[random.Random], str]
    text: bool  # analysed with message-content analytics on
    exchanges: int = 1400


def _chatty(rng: random.Random) -> str:
    return rng.choice(_CHATTY)


def _short(rng: random.Random) -> str:
    return rng.choice(_SHORT)


def _joking(rng: random.Random) -> str:
    return rng.choice(_LAUGHS) if rng.random() < 0.35 else rng.choice(_CHATTY)


_QUIET = {
    "night_weight": 0.05,
    "follow_up": 0.05,
    "facetime_calls": 15,
    "facetime_minutes": (20, 40),
}

PERSONAS: tuple[Persona, ...] = (
    Persona("night_owl", 10, None, _DAY, **{**_QUIET, "night_weight": 0.62}, body=_chatty,
            text=False),
    Persona("storyteller", 10, None, _DAY, **_QUIET, body=_story, text=True),
    Persona("facetimer", 10, None, _DAY, **{**_QUIET, "facetime_calls": 170,
            "facetime_minutes": (55, 85)}, body=_chatty, text=False),
    Persona("social_butterfly", 45, None, _DAY, **_QUIET, body=_chatty, text=False),
    Persona("minimalist", 10, None, _DAY, **_QUIET, body=_short, text=True),
    Persona("loyalist", 8, (40, 30, 20, 2, 2, 2, 2, 2), _DAY, **_QUIET, body=_chatty, text=False),
    Persona("comedian", 10, None, _DAY, **_QUIET, body=_joking, text=True),
    Persona("double_texter", 10, None, _DAY, **{**_QUIET, "follow_up": 0.6}, body=_chatty,
            text=False),
)  # fmt: skip


def _stamp(day: date, seconds: int, tz: ZoneInfo) -> tuple[int, str]:
    moment = datetime(day.year, day.month, day.day, tzinfo=tz) + timedelta(seconds=seconds)
    return int(moment.timestamp()), moment.isoformat(timespec="seconds")


def build_persona_store(persona: Persona, path: Path, *, seed: int = 2026) -> Path:
    """Write the persona's year to a new store at ``path`` and return it."""
    ensure_not_protected(path)
    rng = random.Random(f"{seed}:{persona.id}")
    tz = ZoneInfo(TIMEZONE)
    conn = sqlite3.connect(path)
    conn.executescript(schema_sql())
    meta = {
        "schema_version": str(SCHEMA_VERSION),
        "source": "synthetic",
        "generator": "appleecho.synthetic.personas",
        "generator_version": "1",
        "seed": str(seed),
        "years": json.dumps([YEAR]),
        "timezone": TIMEZONE,
        "fingerprint": f"persona-{persona.id}-{seed}",
    }
    conn.executemany("INSERT INTO dataset_meta VALUES (?, ?)", meta.items())
    names = fixtures.FICTIONAL_NAMES[: persona.contacts]
    for cid, name in enumerate(names, start=1):
        conn.execute("INSERT INTO contacts VALUES (?, ?)", (cid, name))
        conn.execute("INSERT INTO conversations VALUES (?, 'direct', NULL)", (cid,))
        conn.execute("INSERT INTO conversation_participants VALUES (?, ?)", (cid, cid))

    weights = persona.weights or (1.0,) * persona.contacts
    first_day = date(YEAR, 1, 1)
    messages: list[tuple] = []
    for _ in range(persona.exchanges):
        cid = rng.choices(range(1, persona.contacts + 1), weights=weights)[0]
        day = first_day + timedelta(days=rng.randrange(365))
        hours = _NIGHT if rng.random() < persona.night_weight else persona.hours
        start = rng.choice(hours) * 3600 + rng.randrange(3000)
        at = start
        messages.append((cid, 1, *_stamp(day, at, tz), persona.body(rng)))
        if rng.random() < persona.follow_up:
            at += rng.randint(150, 400)
            messages.append((cid, 1, *_stamp(day, at, tz), persona.body(rng)))
        at += rng.randint(60, 500)
        messages.append((cid, 0, *_stamp(day, at, tz), rng.choice(_CHATTY)))
    messages.sort(key=lambda m: m[2])
    conn.executemany(
        "INSERT INTO messages (conversation_id, is_from_me, sender_contact_id, sent_utc,"
        " sent_local, service, body) VALUES (?, ?, ?, ?, ?, 'iMessage', ?)",
        [
            (cid, mine, None if mine else cid, utc, local, body)
            for cid, mine, utc, local, body in messages
        ],
    )
    for _ in range(persona.facetime_calls):
        cid = rng.choices(range(1, persona.contacts + 1), weights=weights)[0]
        day = first_day + timedelta(days=rng.randrange(365))
        utc, local = _stamp(day, rng.choice(_DAY) * 3600 + rng.randrange(3000), tz)
        minutes = rng.randint(*persona.facetime_minutes)
        conn.execute(
            "INSERT INTO calls (contact_id, kind, direction, answered, started_utc, started_local,"
            " duration_seconds) VALUES (?, ?, ?, 1, ?, ?, ?)",
            (
                cid,
                rng.choice(("facetime_video", "facetime_audio")),
                rng.choice(("incoming", "outgoing")),
                utc,
                local,
                minutes * 60 + rng.randrange(60),
            ),
        )
    conn.commit()
    conn.close()
    return path


def persona_scope(persona: Persona) -> AnalysisScope:
    categories = frozenset(DataCategory)
    if not persona.text:
        categories -= {DataCategory.MESSAGE_CONTENT}
    return AnalysisScope(categories=categories, today=FIXTURE_AS_OF)


def persona_wrapped(persona: Persona, folder: Path) -> WrappedInput:
    path = build_persona_store(persona, folder / f"persona-{persona.id}.db")
    from appleecho.store import open_store

    with open_store(path) as conn:
        return compute_wrapped(conn, YEAR, persona_scope(persona))


def persona_fixtures(folder: Path) -> list[dict[str, object]]:
    """Every persona's computed Wrapped input, as the Design Lab gallery loads them."""
    return [
        {
            "persona": p.id,
            "text_analytics": p.text,
            "wrapped": persona_wrapped(p, folder).model_dump(mode="json"),
        }
        for p in PERSONAS
    ]
