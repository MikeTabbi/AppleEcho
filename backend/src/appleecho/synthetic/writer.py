"""Write a synthetic dataset into a fresh AppleEcho store."""

import json
import os
import sqlite3
from contextlib import closing
from dataclasses import asdict
from pathlib import Path

from appleecho.privacy import ensure_not_protected
from appleecho.store import SCHEMA_VERSION, schema_sql
from appleecho.synthetic.generator import GENERATOR_NAME, GENERATOR_VERSION, SyntheticDataset


def write_dataset(dataset: SyntheticDataset, path: Path, *, overwrite: bool = False) -> Path:
    """Write ``dataset`` to ``path`` atomically and return the path.

    Refuses protected Apple locations, so synthetic data can never overwrite Apple's databases.
    """
    path = Path(path)
    ensure_not_protected(path)
    if path.exists() and not overwrite:
        raise FileExistsError(f"{path} already exists; pass overwrite=True to replace it")
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_name(f".{path.name}.partial")
    partial.unlink(missing_ok=True)
    try:
        with closing(sqlite3.connect(partial)) as conn:
            conn.executescript(schema_sql())
            with conn:
                _insert(conn, dataset)
        os.replace(partial, path)
    finally:
        partial.unlink(missing_ok=True)
    return path


def _insert(conn: sqlite3.Connection, dataset: SyntheticDataset) -> None:
    config = dataset.config
    meta = {
        "schema_version": str(SCHEMA_VERSION),
        "source": "synthetic",
        "generator": GENERATOR_NAME,
        "generator_version": GENERATOR_VERSION,
        "seed": str(config.seed),
        "years": json.dumps(list(config.years)),
        "timezone": config.timezone,
        "fingerprint": dataset.fingerprint(),
        "synthetic_storylines": json.dumps(asdict(dataset.storylines), sort_keys=True),
    }
    conn.executemany("INSERT INTO dataset_meta (key, value) VALUES (?, ?)", meta.items())
    conn.executemany(
        "INSERT INTO contacts (id, display_name) VALUES (?, ?)",
        ((c.id, c.display_name) for c in dataset.contacts),
    )
    handles = [(c.id, "phone", c.phone) for c in dataset.contacts]
    handles += [(c.id, "email", c.email) for c in dataset.contacts if c.email]
    conn.executemany("INSERT INTO handles (contact_id, kind, value) VALUES (?, ?, ?)", handles)
    conn.executemany(
        "INSERT INTO conversations (id, kind, title) VALUES (?, ?, ?)",
        ((c.id, c.kind, c.title) for c in dataset.conversations),
    )
    conn.executemany(
        "INSERT INTO conversation_participants (conversation_id, contact_id) VALUES (?, ?)",
        ((c.id, member) for c in dataset.conversations for member in c.participant_ids),
    )
    conn.executemany(
        "INSERT INTO messages (id, conversation_id, is_from_me, sender_contact_id, sent_utc,"
        " sent_local, service, body, has_attachment) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            (
                m.id,
                m.conversation_id,
                int(m.is_from_me),
                m.sender_contact_id,
                m.sent_utc,
                m.sent_local,
                m.service,
                m.body,
                int(m.has_attachment),
            )
            for m in dataset.messages
        ),
    )
    conn.executemany(
        "INSERT INTO calls (id, contact_id, kind, direction, answered, started_utc,"
        " started_local, duration_seconds) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (
            (
                c.id,
                c.contact_id,
                c.kind,
                c.direction,
                int(c.answered),
                c.started_utc,
                c.started_local,
                c.duration_seconds,
            )
            for c in dataset.calls
        ),
    )
