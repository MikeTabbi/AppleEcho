# Contact privacy

A recap is about the user, but almost every statistic involves other people. AppleEcho gives the user two separate kinds of control and applies them in one place on each side of the API.

## Two layers

| Layer | What it is | Applied where | Effect |
|---|---|---|---|
| **Display mode** | A presentation preference: how a visible person is written | Frontend, `src/privacy/contacts.ts` (`displayContact`) | Changes text only. Stored in `localStorage` (`appleecho.preferences.v1`), and contains no communication data |
| **Privacy rules** | Per-person decisions about what the API may send | Backend, `metrics/wrapped.py` (`_visibility` and the filters) | Withheld values never reach the page, so they cannot leak into markup, exports or accessibility labels |

### Display modes

| Mode | Example (fictional) |
|---|---|
| Full name | Avery Lindqvist |
| First name | Avery |
| Initials | A. L. |
| Anonymous | Contact A |

Settings → Contact privacy sets the mode for Wrapped, rankings and overlays. **Export previews ignore it and start at "Anonymous"**. The export choices are No people / Anonymous / Initials / First names, and full names are not offered.

### Privacy rules (per person, per mode)

| Rule | The person… | Their numbers… |
|---|---|---|
| Show normally | Appears per the display mode | Count everywhere |
| **Hide name** | Appears as an anonymous contact ("Contact C"). The letter is the same in every scene | Count, and their per-person details still show |
| **Hide identity** | Appears as "A hidden person": no letter, no id, no per-person details, so scenes cannot be linked | Their message total keeps the ranking honest. Everything else about them is withheld |
| **Exclude from rankings** | Never appears individually (ranking, streak, longest call) | Still count in totals |
| **Exclude entirely** | Never appears | Left out of every number, including totals and personality rules |

The API enforces the rules:
- the name is sent only when the visibility is `shown`;
- the id is withheld for `identity_hidden`, `excluded` and `unknown_caller`;
- `exclude_all` contacts are filtered out in SQL before any aggregate is computed.

Rules are stored per data mode, so a rule for a synthetic person can never apply to a real person with the same id.

## Consistent anonymous labels

`anonymousLetters()` letters people in the order the story meets them (ranking, then streak, then longest call), so "Contact B" is the same person in every scene, overlay and export of one recap. People without an id get no letter.

## Fixed labels

| Visibility | Label |
|---|---|
| `identity_hidden` | "A hidden person" |
| `excluded` | "Someone you excluded" |
| `unknown_caller` | "An unknown caller" |
| `name_hidden` / `name_unavailable` (no Contacts) | "Contact X" |

## Nothing leaks around the display

- Every scene, overlay, ranking, `aria-label` and export line goes through `displayContact`. No Wrapped component renders `display_name` directly. The one exception is the rules list in Settings → Contact privacy: it names people so the user can choose whom a rule applies to. It is never part of a recap or an export.
- Screen-reader sentences use the same label as the visible text.
- Sphere glyphs use the label's initial. Hidden and excluded people have none.

## Tests

- `src/privacy/contacts.test.ts`: every mode and visibility, letter stability, hidden people get no letter or initial.
- `WrappedPlayer.test.tsx`: the anonymous mode applies to spheres, labels, the drill-down and the export; export previews hide names by default and can leave people out entirely.
- `Settings.test.tsx`: five rule options with distinct behaviours, preferences persist.
- Backend `test_coverage_and_scope.py`: hide name and hide identity payloads; `exclude_individual` keeps totals but removes the person; `exclude_all` removes their interactions from every total; longest-call attribution respects rules; names hidden when Contacts is unavailable.
