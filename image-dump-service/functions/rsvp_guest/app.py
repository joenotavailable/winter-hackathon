"""
POST /parties/{partyId}/rsvp
Header: X-Guest-Id: <client-generated uuid, same one used for photo uploads>
Body: {"name": "Priya", "status": "yes" | "no" | "maybe", "plusOnes": 1}

Idempotent per guest -- re-submitting just overwrites that guest's own
RSVP row (SK = RSVP#<guestId>), so changing your mind doesn't create
duplicates.
"""
import json
import common

ALLOWED_STATUS = {"yes", "no", "maybe"}


def lambda_handler(event, context):
    party_id = event["pathParameters"]["partyId"]
    party = common.get_party_item(party_id)
    if not party:
        return common.response(404, {"error": "party not found"})

    body = json.loads(event.get("body") or "{}")
    status = body.get("status")
    if status not in ALLOWED_STATUS:
        return common.response(400, {"error": "status must be yes, no, or maybe"})

    guest_id = common.guest_id_from(event)
    if guest_id != "anonymous" and party.get("creatorGuestId") == guest_id:
        return common.response(403, {"error": "Hosts cannot RSVP to their own party."})
    plus_ones = int(body.get("plusOnes", 0) or 0)

    common.table().put_item(Item={
        "partyId": party_id,
        "SK": common.rsvp_sk(guest_id),
        "guestId": guest_id,
        "name": body.get("name", "Guest"),
        "status": status,
        "plusOnes": plus_ones,
        "respondedAt": common.now_epoch(),
    })

    return common.response(200, {"guestId": guest_id, "status": status, "plusOnes": plus_ones})
