"""
POST /parties

Creates the party/invite record. Returns the host secret EXACTLY ONCE --
it is never stored in plaintext, only its hash, so the caller's browser
must hang on to it (localStorage) to edit the party or see the RSVP list
later.

Body:
{
  "title": "Avni's Winter Rooftop Thing",
  "theme": "winter-fairylights",      // a templateId from GET /templates?kind=invite
  "date": "2026-12-24T19:00:00+05:30",
  "location": "Terrace, B Block",
  "canvasState": { ... }               // optional; omit to start from the theme's blank template
}
"""
import json
import secrets
import common


def lambda_handler(event, context):
    body = json.loads(event.get("body") or "{}")

    try:
        cutoff = common.event_expiry(body.get("date"))
    except (TypeError, ValueError, OverflowError):
        return common.response(400, {"error": "Choose an event date and time."})

    party_id = common.new_id()
    host_secret = secrets.token_hex(16)

    item = {
        "partyId": party_id,
        "SK": common.meta_sk(),
        "title": body.get("title", "Untitled Party"),
        "theme": body.get("theme"),
        "date": body.get("date"),
        "location": body.get("location"),
        "canvasState": body.get("canvasState"),
        "hostSecretHash": common.hash_secret(host_secret),
        "createdAt": common.now_epoch(),
        "creatorGuestId": common.guest_id_from(event),
        "photoExpiresAt": cutoff,
        "photoCleanup": "pending",
    }
    common.table().put_item(Item=item)

    return common.response(200, {
        "partyId": party_id,
        "hostSecret": host_secret,
        "shareLink": f"/p/{party_id}",
    })
