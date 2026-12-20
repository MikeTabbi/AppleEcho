"""Contact privacy rules (docs/PRIVACY.md, "Contact privacy").

Rules are stored per data mode, so a rule made for a synthetic person never applies to a real
one. They change what the API sends: a hidden name or identity is withheld at the source, so it
cannot reach the page, an export or an accessibility label.
"""

from typing import Literal

from fastapi import APIRouter, Path, Request
from pydantic import BaseModel, ConfigDict

from appleecho.api.deps import require_records, service
from appleecho.consent import ContactRule, PersistedState
from appleecho.providers import DataCategory

router = APIRouter(prefix="/privacy", tags=["privacy"])


class ContactEntry(BaseModel):
    contact_id: int
    #: The user's own settings page shows names, so a hidden person can be found and unhidden.
    #: Null when Contacts is unavailable.
    display_name: str | None
    rule: ContactRule | None


class ContactPrivacy(BaseModel):
    mode: str
    contacts: list[ContactEntry]


def _list(request: Request) -> ContactPrivacy:
    svc = service(request)
    active = require_records(svc.active())
    assert active.provider is not None  # noqa: S101
    names_ok = DataCategory.CONTACTS in active.usable
    with active.provider.open_records() as conn:
        rows = conn.execute(
            """
            SELECT c.id, c.display_name, COUNT(m.id) AS n
            FROM contacts c
            LEFT JOIN conversation_participants p ON p.contact_id = c.id
            LEFT JOIN conversations v ON v.id = p.conversation_id AND v.kind = 'direct'
            LEFT JOIN messages m ON m.conversation_id = v.id
            GROUP BY c.id ORDER BY n DESC, c.id
            """
        ).fetchall()
    return ContactPrivacy(
        mode=active.mode,
        contacts=[
            ContactEntry(
                contact_id=row[0],
                display_name=row[1] if names_ok else None,
                rule=active.contact_rules.get(row[0]),  # type: ignore[arg-type]
            )
            for row in rows
        ],
    )


@router.get("/contacts")
def get_contacts(request: Request) -> ContactPrivacy:
    """People in the active dataset, most messaged first, with any rule applied to them."""
    return _list(request)


class RuleChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    rule: ContactRule | Literal["none"]


@router.put("/contacts/{contact_id}")
def put_rule(
    request: Request, body: RuleChange, contact_id: int = Path(ge=1, le=2**31)
) -> ContactPrivacy:
    svc = service(request)
    mode = svc.state.mode

    def change(state: PersistedState) -> PersistedState:
        rules = dict(state.contact_rules.get(mode, {}))
        if body.rule == "none":
            rules.pop(contact_id, None)
        else:
            rules[contact_id] = body.rule
        state.contact_rules = {**state.contact_rules, mode: rules}
        return state

    svc.update(change)
    return _list(request)
