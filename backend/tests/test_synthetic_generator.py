import re
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from appleecho.synthetic import GeneratorConfig, SyntheticDataset, fixtures, generate
from appleecho.synthetic.generator import MARATHON_CALL_SECONDS, STREAK_DAYS

FICTIONAL_PHONE = re.compile(r"^\+1\d{3}55501\d{2}$")  # 555-0100 … 555-0199 only


def test_same_config_produces_identical_data(dataset: SyntheticDataset) -> None:
    assert generate(GeneratorConfig()).fingerprint() == dataset.fingerprint()


def test_different_seed_produces_different_data(dataset: SyntheticDataset) -> None:
    assert generate(GeneratorConfig(seed=7)).fingerprint() != dataset.fingerprint()


def test_every_identity_is_fictional(dataset: SyntheticDataset) -> None:
    for contact in dataset.contacts:
        assert contact.display_name in fixtures.FICTIONAL_NAMES
        assert FICTIONAL_PHONE.match(contact.phone), contact.phone
        if contact.email:
            assert contact.email.rsplit("@", 1)[1] in fixtures.EMAIL_DOMAINS
    phones = [c.phone for c in dataset.contacts]
    assert len(set(phones)) == len(phones)


def test_events_stay_inside_the_configured_years_and_local_times_agree(
    dataset: SyntheticDataset,
) -> None:
    tz = ZoneInfo(dataset.config.timezone)
    events = [(m.sent_utc, m.sent_local) for m in dataset.messages]
    events += [(c.started_utc, c.started_local) for c in dataset.calls]
    for utc, local in events:
        assert datetime.fromtimestamp(utc, tz).isoformat(timespec="seconds") == local
        assert int(local[:4]) in dataset.config.years


def test_ids_are_sequential_and_events_chronological(dataset: SyntheticDataset) -> None:
    assert [m.id for m in dataset.messages] == list(range(1, len(dataset.messages) + 1))
    assert [c.id for c in dataset.calls] == list(range(1, len(dataset.calls) + 1))
    message_times = [m.sent_utc for m in dataset.messages]
    call_times = [c.started_utc for c in dataset.calls]
    assert message_times == sorted(message_times)
    assert call_times == sorted(call_times)


def test_senders_belong_to_their_conversation(dataset: SyntheticDataset) -> None:
    conversations = {c.id: c for c in dataset.conversations}
    for message in dataset.messages:
        conversation = conversations[message.conversation_id]
        assert message.service == conversation.service
        if message.is_from_me:
            assert message.sender_contact_id is None
        else:
            assert message.sender_contact_id in conversation.participant_ids


def test_missed_calls_have_no_duration(dataset: SyntheticDataset) -> None:
    assert all(c.duration_seconds == 0 for c in dataset.calls if not c.answered)
    assert all(c.duration_seconds > 0 for c in dataset.calls if c.answered)


def test_the_marathon_call_is_the_unique_longest_call(dataset: SyntheticDataset) -> None:
    story = dataset.storylines
    longest = max(dataset.calls, key=lambda c: c.duration_seconds)
    assert longest.id == story.marathon_call_id
    assert longest.duration_seconds == MARATHON_CALL_SECONDS
    assert longest.kind == "facetime_video"
    assert longest.contact_id == story.facetime_contact_id
    assert longest.started_local.startswith(str(dataset.config.primary_year))
    assert sum(c.duration_seconds == MARATHON_CALL_SECONDS for c in dataset.calls) == 1


def _longest_streaks(dataset: SyntheticDataset, year: int) -> dict[int, int]:
    """Longest run of consecutive local days with a 1:1 message or an answered call, per contact.

    This mirrors the draft definition in docs/METRIC_DEFINITIONS.md ("communication streak").
    """
    direct = {c.id: c.participant_ids[0] for c in dataset.conversations if c.kind == "direct"}
    days: dict[int, set[date]] = defaultdict(set)
    for m in dataset.messages:
        if m.conversation_id in direct and m.sent_local.startswith(str(year)):
            days[direct[m.conversation_id]].add(date.fromisoformat(m.sent_local[:10]))
    for c in dataset.calls:
        if c.answered and c.contact_id is not None and c.started_local.startswith(str(year)):
            days[c.contact_id].add(date.fromisoformat(c.started_local[:10]))
    longest: dict[int, int] = {}
    for contact_id, active in days.items():
        best = run = 0
        previous: date | None = None
        for day in sorted(active):
            run = run + 1 if previous and day - previous == timedelta(days=1) else 1
            best, previous = max(best, run), day
        longest[contact_id] = best
    return longest


def test_the_planted_streak_is_exact_and_the_longest(dataset: SyntheticDataset) -> None:
    streaks = _longest_streaks(dataset, dataset.config.primary_year)
    streak_contact = dataset.storylines.streak_contact_id
    assert streaks[streak_contact] == STREAK_DAYS
    assert max(v for k, v in streaks.items() if k != streak_contact) < STREAK_DAYS


def test_the_chaos_group_is_the_busiest_group(dataset: SyntheticDataset) -> None:
    year = str(dataset.config.primary_year)
    groups = {c.id for c in dataset.conversations if c.kind == "group"}
    volume = Counter(
        m.conversation_id
        for m in dataset.messages
        if m.conversation_id in groups and m.sent_local.startswith(year)
    )
    assert volume.most_common(1)[0][0] == dataset.storylines.chaos_group_conversation_id


def test_the_night_owl_contact_writes_late(dataset: SyntheticDataset) -> None:
    def late_share(messages: list) -> float:
        late = sum(1 for m in messages if int(m.sent_local[11:13]) in {22, 23, 0, 1, 2, 3})
        return late / len(messages)

    owl = dataset.storylines.night_owl_contact_id
    received = [m for m in dataset.messages if not m.is_from_me]
    from_owl = [m for m in received if m.sender_contact_id == owl]
    assert late_share(from_owl) > 2 * late_share(received)


def test_volumes_are_plausible_and_grow_year_on_year(dataset: SyntheticDataset) -> None:
    per_year = Counter(m.sent_local[:4] for m in dataset.messages)
    assert 12_000 <= per_year["2026"] <= 25_000
    assert per_year["2025"] < per_year["2026"]
    sent = sum(m.is_from_me for m in dataset.messages)
    assert 0.35 < sent / len(dataset.messages) < 0.65


@pytest.mark.parametrize(
    "kwargs",
    [
        {"years": (2026, 2025)},
        {"years": ()},
        {"contact_count": 3},
        {"group_count": 0},
        {"messages_per_day": 0},
    ],
)
def test_invalid_configs_are_rejected(kwargs: dict) -> None:
    with pytest.raises(ValueError):
        GeneratorConfig(**kwargs)


def test_unknown_timezones_are_rejected() -> None:
    with pytest.raises(KeyError):  # zoneinfo.ZoneInfoNotFoundError subclasses KeyError
        GeneratorConfig(timezone="Mars/Olympus_Mons")
