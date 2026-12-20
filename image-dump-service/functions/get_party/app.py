"""
GET /parties/{partyId}

Public view of the invite -- anyone with the link can load this, no auth.
Deliberately strips hostSecretHash before returning anything.
"""
import common


def lambda_handler(event, context):
    party_id = event["pathParameters"]["partyId"]
    item = common.get_party_item(party_id)
    if not item:
        return common.response(404, {"error": "party not found"})

    rsvp_resp = common.table().query(
        KeyConditionExpression="partyId = :p AND begins_with(SK, :pfx)",
        ExpressionAttributeValues={":p": party_id, ":pfx": "RSVP#"},
        Select="COUNT",
    )

    return common.response(200, {
        "partyId": party_id,
        "title": item.get("title"),
        "theme": item.get("theme"),
        "date": item.get("date"),
        "location": item.get("location"),
        "canvasState": item.get("canvasState"),
        "photoExpiresAt": common.photo_expiry(item),
        "rsvpCount": rsvp_resp.get("Count", 0),
    })
