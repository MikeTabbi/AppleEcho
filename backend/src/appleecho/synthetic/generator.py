"""Deterministic synthetic communication data for AppleEcho development.

Everything produced here is fictional (see fixtures.py). The same ``GeneratorConfig`` always
produces identical records; tests rely on that, and so will the Wrapped prototype.

Planted storylines guarantee that the data exercises every Wrapped scene: a long daily streak, a
marathon FaceTime call, a chaotic group chat, a night-owl contact and two long-form writers. They
live in the primary (most recent) year and are recorded in ``SyntheticDataset.storylines``.
See docs/METRIC_DEFINITIONS.md, "Synthetic dataset".
"""

import hashlib
import json
import math
import random
from dataclasses import asdict, dataclass
from datetime import date, datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from appleecho.synthetic import fixtures

GENERATOR_NAME = "appleecho.synthetic"
GENERATOR_VERSION = "1"
DEFAULT_SEED = 2026
DEFAULT_YEARS = (2025, 2026)

# Shape of the simulated years: tuned for plausibility, not to resemble any real person.
_DIRECT_SHARE = 0.7  # share of message volume in 1:1 conversations; the rest is group chat
_MEAN_SESSION = 7.0  # messages per 1:1 conversation burst
_MEAN_GROUP_SESSION = 11.0
_YEAR_GROWTH = 0.86  # each earlier year carries 86% of the next year's volume
_ATTACHMENT_RATE = 0.04
_MY_DOUBLE_TEXT = 0.42  # chance that I send another message before a reply
_MY_EMOJI_RATE = 0.28
_MY_LONG_FORM = 0.05
_NATURAL_CALL_CAP = 3 * 3600  # natural calls never exceed this...
MARATHON_CALL_SECONDS = 4 * 3600 + 47 * 60 + 12  # ...so the planted marathon is the longest
STREAK_DAYS = 214
_STREAK_START = (2, 9)  # month, day in the primary year
_CALL_MEDIAN_SECONDS = {"phone": 240, "facetime_audio": 540, "facetime_video": 960}

# Relative likelihood that a conversation starts in each local hour (index 0 = midnight).
_DAY_HOURS = (0.15, 0.08, 0.04, 0.03, 0.03, 0.06, 0.25, 0.6, 0.9, 1.0, 1.0, 1.1,
              1.3, 1.2, 1.0, 1.0, 1.1, 1.3, 1.6, 1.9, 2.0, 1.8, 1.2, 0.5)  # fmt: skip
_NIGHT_HOURS = (1.4, 1.2, 0.9, 0.5, 0.2, 0.08, 0.05, 0.1, 0.25, 0.4, 0.5, 0.6,
                0.7, 0.7, 0.6, 0.6, 0.7, 0.8, 1.0, 1.2, 1.5, 1.8, 2.1, 2.0)  # fmt: skip
_EVENING_HOURS = (0.1, 0.05, 0.02, 0.01, 0.01, 0.02, 0.05, 0.15, 0.3, 0.4, 0.4, 0.5,
                  0.6, 0.5, 0.4, 0.4, 0.5, 0.8, 1.3, 1.9, 2.4, 2.3, 1.6, 0.6)  # fmt: skip

Service = Literal["iMessage", "SMS", "RCS"]
CallKind = Literal["facetime_video", "facetime_audio", "phone"]


@dataclass(frozen=True, slots=True)
class GeneratorConfig:
    seed: int = DEFAULT_SEED
    years: tuple[int, ...] = DEFAULT_YEARS
    timezone: str = "America/New_York"
    contact_count: int = 32
    group_count: int = 5
    messages_per_day: float = 44.0  # primary-year average, all conversations, both directions

    def __post_init__(self) -> None:
        if not self.years or tuple(sorted(set(self.years))) != self.years:
            raise ValueError("years must be a non-empty, strictly increasing tuple")
        if not 8 <= self.contact_count <= len(fixtures.FICTIONAL_NAMES):
            raise ValueError(f"contact_count must be 8-{len(fixtures.FICTIONAL_NAMES)}")
        if not 1 <= self.group_count <= len(fixtures.GROUP_NAMES):
            raise ValueError(f"group_count must be 1-{len(fixtures.GROUP_NAMES)}")
        if self.messages_per_day <= 0:
            raise ValueError("messages_per_day must be positive")
        ZoneInfo(self.timezone)  # raises for an unknown zone

    @property
    def primary_year(self) -> int:
        return self.years[-1]


@dataclass(frozen=True, slots=True)
class Contact:
    id: int
    display_name: str
    phone: str
    email: str | None


@dataclass(frozen=True, slots=True)
class Conversation:
    id: int
    kind: Literal["direct", "group"]
    title: str | None
    participant_ids: tuple[int, ...]
    service: Service


@dataclass(frozen=True, slots=True)
class Message:
    id: int
    conversation_id: int
    is_from_me: bool
    sender_contact_id: int | None
    sent_utc: int
    sent_local: str
    service: Service
    body: str | None
    has_attachment: bool


@dataclass(frozen=True, slots=True)
class Call:
    id: int
    contact_id: int | None
    kind: CallKind
    direction: Literal["incoming", "outgoing"]
    answered: bool
    started_utc: int
    started_local: str
    duration_seconds: int


@dataclass(frozen=True, slots=True)
class PlantedStorylines:
    streak_contact_id: int
    streak_start: str  # ISO date, primary year
    streak_days: int
    facetime_contact_id: int
    marathon_call_id: int
    marathon_seconds: int
    night_owl_contact_id: int
    storyteller_contact_ids: tuple[int, ...]
    chaos_group_conversation_id: int


@dataclass(frozen=True, slots=True)
class SyntheticDataset:
    config: GeneratorConfig
    contacts: tuple[Contact, ...]
    conversations: tuple[Conversation, ...]
    messages: tuple[Message, ...]
    calls: tuple[Call, ...]
    storylines: PlantedStorylines

    def fingerprint(self) -> str:
        """SHA-256 over the canonical JSON of every record; identical data ⇔ identical hash."""
        digest = hashlib.sha256(json.dumps(asdict(self.config), sort_keys=True).encode())
        for records in (self.contacts, self.conversations, self.messages, self.calls):
            for record in records:
                digest.update(json.dumps(asdict(record), sort_keys=True).encode())
                digest.update(b"\n")
        return digest.hexdigest()


@dataclass(frozen=True, slots=True)
class _Profile:
    weight: float  # share of 1:1 message volume
    hours: tuple[float, ...]
    double_text: float
    emoji_rate: float
    long_form: float
    service: Service
    call_rates: dict[CallKind, float]  # expected calls per day, by kind


@dataclass(slots=True)
class _Pending:
    """An event before ids are assigned. ``seq`` makes ordering of simultaneous events stable."""

    utc: int
    seq: int
    fields: tuple


def generate(config: GeneratorConfig | None = None) -> SyntheticDataset:
    config = config or GeneratorConfig()
    rng = random.Random(config.seed)
    tz = ZoneInfo(config.timezone)

    contacts = _make_contacts(rng, config)
    ranking = [c.id for c in contacts]
    rng.shuffle(ranking)  # affinity rank is independent of id, so id order never implies rank
    profiles = _make_profiles(rng, ranking)
    conversations, group_weights = _make_conversations(rng, config, contacts, ranking, profiles)
    direct_by_contact = {c.participant_ids[0]: c for c in conversations if c.kind == "direct"}
    groups = [c for c in conversations if c.kind == "group"]

    primary = config.primary_year
    streak_contact, facetime_contact = ranking[0], ranking[1]
    streak_start = date(primary, *_STREAK_START)
    streak_end = streak_start + timedelta(days=STREAK_DAYS - 1)
    # Quiet days bracket the streak so its length is exactly STREAK_DAYS.
    quiet_days = {streak_start - timedelta(days=1), streak_end + timedelta(days=1)}
    july = date(primary, 7, 18)
    marathon_day = july + timedelta(days=(5 - july.weekday()) % 7)  # first Saturday on/after

    end_utc = _at(_day_start(date(config.years[-1] + 1, 1, 1), tz), 0)
    # Events with the streak contact are dropped on quiet days, even when a late conversation
    # from the previous evening would spill past midnight into them.
    quiet_ranges = [
        (_at(_day_start(q, tz), 0), _at(_day_start(q + timedelta(days=1), tz), 0))
        for q in sorted(quiet_days)
    ]

    def quiet(utc: int) -> bool:
        return any(start <= utc < end for start, end in quiet_ranges)

    messages: list[_Pending] = []
    calls: list[_Pending] = []
    seq = 0

    day = date(config.years[0], 1, 1)
    while day.year <= config.years[-1]:
        midnight = _day_start(day, tz)
        factor = _day_factor(rng, day) * _YEAR_GROWTH ** (primary - day.year)

        for contact_id in sorted(direct_by_contact):
            profile = profiles[contact_id]
            conv = direct_by_contact[contact_id]
            expected = config.messages_per_day * _DIRECT_SHARE * profile.weight * factor
            sessions = _poisson(rng, expected / _MEAN_SESSION)
            if contact_id == streak_contact and streak_start <= day <= streak_end:
                sessions = max(sessions, 1)
            if contact_id == streak_contact and day in quiet_days:
                sessions = 0
            for _ in range(sessions):
                for utc, fields in _direct_session(rng, conv, contact_id, profile, midnight):
                    if contact_id == streak_contact and quiet(utc):
                        continue
                    messages.append(_Pending(utc, seq, fields))
                    seq += 1

        for group in groups:
            expected = config.messages_per_day * (1 - _DIRECT_SHARE) * group_weights[group.id]
            for _ in range(_poisson(rng, expected * factor / _MEAN_GROUP_SESSION)):
                for utc, fields in _group_session(rng, group, profiles, midnight):
                    messages.append(_Pending(utc, seq, fields))
                    seq += 1

        for contact_id in sorted(profiles):
            if contact_id == streak_contact and day in quiet_days:
                continue
            for kind, rate in profiles[contact_id].call_rates.items():
                for _ in range(_poisson(rng, rate * factor)):
                    utc, fields = _natural_call(
                        rng, contact_id, kind, profiles[contact_id], midnight
                    )
                    calls.append(_Pending(utc, seq, fields))
                    seq += 1
        for _ in range(_poisson(rng, 0.12 * _YEAR_GROWTH ** (primary - day.year))):
            utc, fields = _unknown_caller(rng, midnight)
            calls.append(_Pending(utc, seq, fields))
            seq += 1
        if day == marathon_day:
            utc = _at(midnight, 21 * 3600 + 12 * 60)
            fields = (facetime_contact, "facetime_video", "outgoing", True, MARATHON_CALL_SECONDS)
            calls.append(_Pending(utc, seq, fields))
            seq += 1

        day += timedelta(days=1)

    final_messages = tuple(
        _to_message(i, p, tz) for i, p in enumerate(_ordered(messages, end_utc), start=1)
    )
    final_calls = tuple(_to_call(i, p, tz) for i, p in enumerate(_ordered(calls, end_utc), start=1))
    marathon = next(c for c in final_calls if c.duration_seconds == MARATHON_CALL_SECONDS)

    return SyntheticDataset(
        config=config,
        contacts=contacts,
        conversations=conversations,
        messages=final_messages,
        calls=final_calls,
        storylines=PlantedStorylines(
            streak_contact_id=streak_contact,
            streak_start=streak_start.isoformat(),
            streak_days=STREAK_DAYS,
            facetime_contact_id=facetime_contact,
            marathon_call_id=marathon.id,
            marathon_seconds=MARATHON_CALL_SECONDS,
            night_owl_contact_id=ranking[3],
            storyteller_contact_ids=(ranking[2], ranking[7]),
            chaos_group_conversation_id=groups[0].id,
        ),
    )


# ── Building blocks ──────────────────────────────────────────────────────────


def _make_contacts(rng: random.Random, config: GeneratorConfig) -> tuple[Contact, ...]:
    names = rng.sample(fixtures.FICTIONAL_NAMES, config.contact_count)
    lines = rng.sample(range(100), config.contact_count)  # 555-0100 … 555-0199
    contacts = []
    for contact_id, (name, line) in enumerate(zip(names, lines, strict=True), start=1):
        phone = f"+1{rng.choice(fixtures.AREA_CODES)}555{100 + line:04d}"
        email = None
        if rng.random() < 0.4:
            local_part = name.lower().replace(" ", ".")
            email = f"{local_part}@{rng.choice(fixtures.EMAIL_DOMAINS)}"
        contacts.append(Contact(contact_id, name, phone, email))
    return tuple(contacts)


def _make_profiles(rng: random.Random, ranking: list[int]) -> dict[int, _Profile]:
    raw = [1 / (rank + 1) ** 1.15 for rank in range(len(ranking))]
    total = sum(raw)
    special_service: dict[int, Service] = {9: "SMS", 13: "RCS", 17: "SMS", 24: "SMS"}
    profiles: dict[int, _Profile] = {}
    for rank, contact_id in enumerate(ranking):
        inner = rank < 5
        base_hours = _NIGHT_HOURS if rank == 3 else _DAY_HOURS
        hours = tuple(h * rng.lognormvariate(0, 0.25) for h in base_hours)
        call_rates: dict[CallKind, float] = {
            "facetime_video": rng.uniform(0.05, 0.12) if inner else rng.uniform(0.002, 0.02),
            "facetime_audio": rng.uniform(0.03, 0.06) if inner else rng.uniform(0.002, 0.015),
            "phone": rng.uniform(0.04, 0.08) if inner else rng.uniform(0.005, 0.03),
        }
        if rank == 1:  # the FaceTime partner
            call_rates["facetime_video"], call_rates["facetime_audio"] = 0.32, 0.08
        profiles[contact_id] = _Profile(
            weight=raw[rank] / total,
            hours=hours,
            double_text=rng.uniform(0.15, 0.45),
            emoji_rate=rng.uniform(0.03, 0.55),
            long_form=0.25 if rank in (2, 7) else rng.uniform(0.0, 0.06),
            service=special_service.get(rank, "iMessage"),
            call_rates=call_rates,
        )
    return profiles


def _make_conversations(
    rng: random.Random,
    config: GeneratorConfig,
    contacts: tuple[Contact, ...],
    ranking: list[int],
    profiles: dict[int, _Profile],
) -> tuple[tuple[Conversation, ...], dict[int, float]]:
    conversations = [
        Conversation(c.id, "direct", None, (c.id,), profiles[c.id].service) for c in contacts
    ]
    titles = rng.sample(fixtures.GROUP_NAMES, config.group_count)
    others = [cid for cid in ranking if cid not in ranking[:5:2]]
    shares = [rng.uniform(0.5, 1.5) for _ in range(config.group_count - 1)]
    weights: dict[int, float] = {}
    for index, title in enumerate(titles):
        conv_id = len(contacts) + index + 1
        if index == 0:  # the chaos group: big, busy, full of inner-circle friends
            members = ranking[:5:2] + rng.sample(others, 4)
            weights[conv_id] = 0.45
        else:
            members = rng.sample(ranking, rng.randint(3, 6))
            weights[conv_id] = 0.55 * shares[index - 1] / sum(shares) if shares else 0.0
        conversations.append(
            Conversation(conv_id, "group", title, tuple(sorted(members)), "iMessage")
        )
    if config.group_count == 1:
        weights[len(contacts) + 1] = 1.0
    return tuple(conversations), weights


def _direct_session(
    rng: random.Random, conv: Conversation, contact_id: int, profile: _Profile, midnight: datetime
) -> list[tuple[int, tuple]]:
    utc = _at(midnight, _start_second(rng, profile.hours))
    from_me = rng.random() < 0.5
    out = []
    for index in range(1 + _poisson(rng, _MEAN_SESSION - 1)):
        if index:
            same = rng.random() < (_MY_DOUBLE_TEXT if from_me else profile.double_text)
            from_me = from_me if same else not from_me
            utc += _gap(rng, same)
        if from_me:
            body, attach = _body(rng, _MY_EMOJI_RATE, _MY_LONG_FORM)
        else:
            body, attach = _body(rng, profile.emoji_rate, profile.long_form)
        sender = None if from_me else contact_id
        out.append((utc, (conv.id, from_me, sender, conv.service, body, attach)))
    return out


def _group_session(
    rng: random.Random, group: Conversation, profiles: dict[int, _Profile], midnight: datetime
) -> list[tuple[int, tuple]]:
    utc = _at(midnight, _start_second(rng, _DAY_HOURS))
    members = list(group.participant_ids)
    member_weights = [profiles[m].weight + 0.02 for m in members]
    sender: int | None = None
    out = []
    for index in range(1 + _poisson(rng, _MEAN_GROUP_SESSION - 1)):
        same = index > 0 and rng.random() < 0.33
        if index:
            utc += _gap(rng, same)
        if not same:
            sender = None if rng.random() < 0.2 else rng.choices(members, member_weights)[0]
        if sender is None:
            body, attach = _body(rng, _MY_EMOJI_RATE, _MY_LONG_FORM)
        else:
            body, attach = _body(rng, profiles[sender].emoji_rate, profiles[sender].long_form)
        out.append((utc, (group.id, sender is None, sender, group.service, body, attach)))
    return out


def _natural_call(
    rng: random.Random, contact_id: int, kind: CallKind, profile: _Profile, midnight: datetime
) -> tuple[int, tuple]:
    hours = profile.hours if kind == "phone" else _EVENING_HOURS
    utc = _at(midnight, _start_second(rng, hours))
    direction = "outgoing" if rng.random() < 0.52 else "incoming"
    answered = rng.random() < (0.84 if direction == "outgoing" else 0.78)
    duration = 0
    if answered:
        sampled = rng.lognormvariate(math.log(_CALL_MEDIAN_SECONDS[kind]), 0.85)
        while sampled > _NATURAL_CALL_CAP:  # resample rather than clip: no fake "3:00:00" calls
            sampled = rng.lognormvariate(math.log(_CALL_MEDIAN_SECONDS[kind]), 0.85)
        duration = int(max(5.0, sampled))
    return utc, (contact_id, kind, direction, answered, duration)


def _unknown_caller(rng: random.Random, midnight: datetime) -> tuple[int, tuple]:
    utc = _at(midnight, rng.randint(8, 20) * 3600 + rng.randrange(3600))
    answered = rng.random() < 0.15
    duration = int(max(5.0, rng.lognormvariate(math.log(40), 0.6))) if answered else 0
    return utc, (None, "phone", "incoming", answered, duration)


def _body(rng: random.Random, emoji_rate: float, long_form: float) -> tuple[str | None, bool]:
    if rng.random() < _ATTACHMENT_RATE:
        caption = rng.choice(fixtures.ATTACHMENT_CAPTIONS) if rng.random() < 0.3 else None
        return caption, True
    if rng.random() < long_form:
        text = " ".join(rng.sample(fixtures.STORY_SENTENCES, rng.randint(1, 3)))
    else:
        text = rng.choice(fixtures.PHRASES)
    if rng.random() < emoji_rate:
        emoji = rng.choices(fixtures.EMOJI, weights=fixtures.EMOJI_WEIGHTS, k=rng.randint(1, 3))
        text = f"{text} {''.join(emoji)}"
    return text, False


def _gap(rng: random.Random, same_sender: bool) -> int:
    if same_sender:
        return 2 + int(rng.expovariate(1 / 40))
    if rng.random() < 0.1:
        return rng.randint(20 * 60, 90 * 60)  # a slow reply
    return 5 + int(rng.expovariate(1 / 150))


def _day_factor(rng: random.Random, day: date) -> float:
    weekday = (0.95, 0.93, 0.95, 1.0, 1.15, 1.25, 1.1)[day.weekday()]
    seasonal = 1.0 + 0.12 * math.sin(2 * math.pi * (day.timetuple().tm_yday - 100) / 365.25)
    holidays = 1.35 if (day.month == 12 and day.day >= 20) or (day.month, day.day) == (1, 1) else 1
    return weekday * seasonal * holidays * rng.lognormvariate(0, 0.22)


def _poisson(rng: random.Random, lam: float) -> int:
    if lam <= 0:
        return 0
    if lam > 30:  # normal approximation keeps large draws cheap
        return max(0, round(rng.gauss(lam, math.sqrt(lam))))
    threshold, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= rng.random()
        if p <= threshold:
            return k
        k += 1


def _day_start(day: date, tz: ZoneInfo) -> datetime:
    return datetime(day.year, day.month, day.day, tzinfo=tz)


def _at(day_start: datetime, seconds: int) -> int:
    """UTC epoch of the local wall-clock time ``seconds`` after midnight.

    Aware-datetime arithmetic is wall-clock arithmetic, so the result always falls on the same
    local date, including on 23- and 25-hour daylight-saving days.
    """
    return int((day_start + timedelta(seconds=seconds)).timestamp())


def _start_second(rng: random.Random, hour_weights: tuple[float, ...]) -> int:
    return rng.choices(range(24), weights=hour_weights)[0] * 3600 + rng.randrange(3600)


def _local_iso(utc: int, tz: ZoneInfo) -> str:
    return datetime.fromtimestamp(utc, tz).isoformat(timespec="seconds")


def _ordered(events: list[_Pending], end_utc: int) -> list[_Pending]:
    return sorted((e for e in events if e.utc < end_utc), key=lambda e: (e.utc, e.seq))


def _to_message(message_id: int, event: _Pending, tz: ZoneInfo) -> Message:
    conversation_id, from_me, sender, service, body, attachment = event.fields
    local = _local_iso(event.utc, tz)
    return Message(
        message_id, conversation_id, from_me, sender, event.utc, local, service, body, attachment
    )


def _to_call(call_id: int, event: _Pending, tz: ZoneInfo) -> Call:
    contact_id, kind, direction, answered, duration = event.fields
    local = _local_iso(event.utc, tz)
    return Call(call_id, contact_id, kind, direction, answered, event.utc, local, duration)
