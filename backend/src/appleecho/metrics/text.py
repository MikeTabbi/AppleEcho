"""Text metrics. Computed only when message-content analytics is on (docs/METRIC_DEFINITIONS.md).

Message text is read in memory to produce two numbers and is never returned, stored or logged.
"""

import re
import sqlite3
import statistics
import unicodedata

from pydantic import BaseModel

#: "haha" (and longer: "hahaha"), "lol" as whole words, or a laughing emoji.
LAUGHTER = re.compile(r"(?i)(?<![a-z])(?:ha(?:ha)+|lol)(?![a-z])|[😂🤣😆]")

_ZWJ = "\u200d"


def _extends(ch: str) -> bool:
    code = ord(ch)
    return (
        unicodedata.combining(ch) != 0
        or unicodedata.category(ch) in {"Mn", "Me"}
        or 0xFE00 <= code <= 0xFE0F  # variation selectors
        or 0x1F3FB <= code <= 0x1F3FF  # skin-tone modifiers
        or 0xE0020 <= code <= 0xE007F  # tag characters (flag sequences)
    )


def _regional(ch: str) -> bool:
    return 0x1F1E6 <= ord(ch) <= 0x1F1FF


def grapheme_length(text: str) -> int:
    """User-perceived characters: a practical subset of Unicode extended grapheme clusters.

    Handles combining marks, variation selectors, skin tones, zero-width-joiner sequences and
    regional-indicator flag pairs. That covers emoji and accented text in messages. It is not a
    full UAX #29 implementation (Hangul syllable sequences, for one, are counted per code point).
    """
    count = 0
    join_next = False
    regional_open = False
    for ch in unicodedata.normalize("NFC", text):
        if ch == _ZWJ:
            join_next = True
            continue
        if join_next or _extends(ch):
            join_next = False
            continue
        if _regional(ch):
            if regional_open:
                regional_open = False
                continue
            regional_open = True
        else:
            regional_open = False
        count += 1
    return count


class TextMetrics(BaseModel):
    sent_with_text: int
    median_sent_length: float | None
    laughter_share: float | None


def text_metrics(conn: sqlite3.Connection, where: str, params: list[object]) -> TextMetrics:
    """Length and laughter over the user's sent messages that contain text."""
    lengths: list[int] = []
    laughing = sent = 0
    for (body,) in conn.execute(
        f"SELECT body FROM messages WHERE is_from_me = 1 AND {where}",  # noqa: S608 - fixed fragments
        params,
    ):
        sent += 1
        if body:
            lengths.append(grapheme_length(body))
            if LAUGHTER.search(body):
                laughing += 1
    return TextMetrics(
        sent_with_text=len(lengths),
        median_sent_length=float(statistics.median(lengths)) if lengths else None,
        laughter_share=laughing / sent if sent else None,
    )
