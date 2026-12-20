"""What AppleEcho tells the user about each data source before asking for consent.

Consent is recorded against ``EXPLANATION_VERSION``. Any material change to this text must bump
the version, which makes the API ask for consent again rather than carrying an old "yes" over to
a description the user never saw.

Statements about macOS permissions are written as expectations to be confirmed in Phase 3:
no permission has been requested or tested yet (docs/PHASE_3_PLAN.md).
"""

from typing import Literal

from pydantic import BaseModel

from appleecho.providers import DataCategory

EXPLANATION_VERSION = 1

OsPermission = Literal["full_disk_access", "contacts", "same_as_messages"]


class SourceExplanation(BaseModel):
    category: DataCategory
    title: str
    summary: str
    accesses: list[str]
    why: str
    features: list[str]
    os_permission: OsPermission
    os_permission_note: str
    needs_message_content: bool
    processing: str
    storage: str
    revoke: str
    delete: str
    default_enabled: bool


_LOCAL = "Processed on this Mac only. Nothing is uploaded, synced or shared."
_REVOKE_APP = (
    "Turn this source off here at any time. AppleEcho stops using it immediately and discards "
    "results calculated from it."
)
_FDA_NOTE = (
    "macOS protects this database, so reading it is expected to need Full Disk Access for "
    "AppleEcho. Full Disk Access is a broad operating-system permission: it would technically let "
    "AppleEcho read other protected files too. It does not give AppleEcho permission to use them. "
    "AppleEcho reads only the sources you enable here. To withdraw the operating-system "
    "permission, open System Settings → Privacy & Security → Full Disk Access."
)
_DELETE = (
    "Use “Clear generated data” to delete everything AppleEcho has calculated. AppleEcho never "
    "changes or deletes Apple's own databases."
)

EXPLANATIONS: dict[DataCategory, SourceExplanation] = {
    DataCategory.MESSAGES: SourceExplanation(
        category=DataCategory.MESSAGES,
        title="Messages (iMessage, SMS and RCS)",
        summary="Who you messaged, when, in which direction, and over which service.",
        accesses=[
            "When each message was sent or received, and whether you sent it",
            "Which conversation it belongs to, including group chats",
            "The service (iMessage, SMS or RCS) and whether it had an attachment",
            "The phone numbers or email addresses of the people in each conversation",
        ],
        why="Every message statistic in Wrapped and Analytics is counted from these records.",
        features=[
            "Messages sent, received and exchanged",
            "Your most messaged people and your inner circle",
            "Streaks, busiest hours and the double-texting rule",
            "The personality rules that use timing and people",
        ],
        os_permission="full_disk_access",
        os_permission_note=_FDA_NOTE,
        needs_message_content=False,
        processing=(
            f"{_LOCAL} AppleEcho reads a private, read-only copy and never the message text, "
            "unless you also turn on message-content analytics."
        ),
        storage=(
            "Counts and timings are kept in AppleEcho's own database on this Mac. "
            "Temporary copies are deleted after each import."
        ),
        revoke=_REVOKE_APP,
        delete=_DELETE,
        default_enabled=False,
    ),
    DataCategory.FACETIME: SourceExplanation(
        category=DataCategory.FACETIME,
        title="FaceTime history",
        summary="Your FaceTime video and audio calls: when, with whom, and for how long.",
        accesses=[
            "Start time, duration and direction of each FaceTime call",
            "Whether it was video or audio, and whether it was answered",
            "The phone number or email address of the other person",
        ],
        why="FaceTime totals, your longest call and The FaceTimer rule need these records.",
        features=["Your FaceTime era scene", "Longest call", "The FaceTimer personality"],
        os_permission="full_disk_access",
        os_permission_note=_FDA_NOTE,
        needs_message_content=False,
        processing=_LOCAL,
        storage="Call times and durations are kept in AppleEcho's own database on this Mac.",
        revoke=_REVOKE_APP,
        delete=_DELETE,
        default_enabled=False,
    ),
    DataCategory.PHONE: SourceExplanation(
        category=DataCategory.PHONE,
        title="Phone calls",
        summary="Regular phone calls: when, with whom, for how long, and whether answered.",
        accesses=[
            "Start time, duration and direction of each call",
            "Whether it was answered or missed",
            "The phone number of the other person",
        ],
        why="Phone-call statistics and per-person call totals need these records.",
        features=["Phone call totals in contact details", "Days in touch and streaks"],
        os_permission="full_disk_access",
        os_permission_note=_FDA_NOTE,
        needs_message_content=False,
        processing=_LOCAL,
        storage="Call times and durations are kept in AppleEcho's own database on this Mac.",
        revoke=_REVOKE_APP,
        delete=_DELETE,
        default_enabled=False,
    ),
    DataCategory.CONTACTS: SourceExplanation(
        category=DataCategory.CONTACTS,
        title="Contacts",
        summary="Names for the phone numbers and email addresses in your history.",
        accesses=["Names, phone numbers and email addresses of your contacts"],
        why=(
            "Without Contacts, AppleEcho can count conversations but cannot put a name to them, "
            "so people appear as anonymous labels."
        ),
        features=["Names in your inner circle, streaks and longest call"],
        os_permission="contacts",
        os_permission_note=(
            "macOS asks separately for access to Contacts, through its standard Contacts "
            "permission prompt. AppleEcho plans to use Apple's Contacts framework rather than "
            "reading Contacts files. To withdraw the permission, open System Settings → Privacy "
            "& Security → Contacts."
        ),
        needs_message_content=False,
        processing=_LOCAL,
        storage=(
            "Only the names needed to label people are kept, in AppleEcho's own database. "
            "Contact photos are not read."
        ),
        revoke=_REVOKE_APP,
        delete=_DELETE,
        default_enabled=False,
    ),
    DataCategory.MESSAGE_CONTENT: SourceExplanation(
        category=DataCategory.MESSAGE_CONTENT,
        title="Message-content analytics (optional)",
        summary="Reads the text of messages you sent, to measure length and laughter.",
        accesses=["The text of messages you sent"],
        why=(
            "Only three personality rules need text: The Storyteller and The Minimalist "
            "(message length) and The Comedian (laughter). Everything else works without it."
        ),
        features=["The Storyteller, The Minimalist and The Comedian personalities"],
        os_permission="same_as_messages",
        os_permission_note=(
            "Uses the same Messages database as Messages metadata, so no further "
            "operating-system permission is involved. It is a separate choice inside AppleEcho, "
            "and it is off unless you turn it on."
        ),
        needs_message_content=True,
        processing=(
            f"{_LOCAL} Text is measured in memory. Only the resulting numbers are kept. "
            "AppleEcho never shows, exports or stores your message text."
        ),
        storage="Message text is not stored. Only the measurements are kept.",
        revoke=_REVOKE_APP,
        delete=_DELETE,
        default_enabled=False,
    ),
}
