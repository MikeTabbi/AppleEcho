-- AppleEcho normalized store, schema version 1 (appleecho.store.SCHEMA_VERSION).
-- This is AppleEcho's own database, never one of Apple's. See docs/ARCHITECTURE.md, "Data model".
--
-- Timestamps are stored twice and must agree:
--   *_utc   Unix epoch seconds (UTC), for ordering and range queries;
--   *_local ISO-8601 local time with UTC offset in dataset_meta.timezone, for calendar maths
--           (local day = substr(x, 1, 10), local hour = substr(x, 12, 2)).

PRAGMA foreign_keys = ON;

CREATE TABLE dataset_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
) WITHOUT ROWID;

CREATE TABLE contacts (
    id           INTEGER PRIMARY KEY,
    display_name TEXT NOT NULL
);

CREATE TABLE handles (
    id         INTEGER PRIMARY KEY,
    contact_id INTEGER NOT NULL REFERENCES contacts (id),
    kind       TEXT    NOT NULL CHECK (kind IN ('phone', 'email')),
    value      TEXT    NOT NULL UNIQUE
);

CREATE TABLE conversations (
    id    INTEGER PRIMARY KEY,
    kind  TEXT NOT NULL CHECK (kind IN ('direct', 'group')),
    title TEXT  -- group name; NULL for direct conversations
);

CREATE TABLE conversation_participants (
    conversation_id INTEGER NOT NULL REFERENCES conversations (id),
    contact_id      INTEGER NOT NULL REFERENCES contacts (id),
    PRIMARY KEY (conversation_id, contact_id)
) WITHOUT ROWID;

CREATE TABLE messages (
    id                INTEGER PRIMARY KEY,
    conversation_id   INTEGER NOT NULL REFERENCES conversations (id),
    is_from_me        INTEGER NOT NULL CHECK (is_from_me IN (0, 1)),
    sender_contact_id INTEGER REFERENCES contacts (id),
    sent_utc          INTEGER NOT NULL,
    sent_local        TEXT    NOT NULL,
    service           TEXT    NOT NULL CHECK (service IN ('iMessage', 'SMS', 'RCS')),
    -- Synthetic text only. Real message bodies are never stored unless the owner explicitly
    -- enables on-device text analytics (docs/PRIVACY.md).
    body              TEXT,
    has_attachment    INTEGER NOT NULL DEFAULT 0 CHECK (has_attachment IN (0, 1)),
    CHECK ((is_from_me = 1) = (sender_contact_id IS NULL))
);

CREATE INDEX messages_by_time ON messages (sent_utc);
CREATE INDEX messages_by_conversation ON messages (conversation_id, sent_utc);

CREATE TABLE calls (
    id               INTEGER PRIMARY KEY,
    contact_id       INTEGER REFERENCES contacts (id),  -- NULL for unknown callers
    kind             TEXT    NOT NULL CHECK (kind IN ('facetime_video', 'facetime_audio', 'phone')),
    direction        TEXT    NOT NULL CHECK (direction IN ('incoming', 'outgoing')),
    answered         INTEGER NOT NULL CHECK (answered IN (0, 1)),
    started_utc      INTEGER NOT NULL,
    started_local    TEXT    NOT NULL,
    duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
    CHECK (answered = 1 OR duration_seconds = 0)
);

CREATE INDEX calls_by_time ON calls (started_utc);
