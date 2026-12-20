"""
POST /parties/{partyId}/photos/{photoId}/swipe
Body: {"action": "keep" | "discard"}

Soft-delete only -- "discard" flips a status flag so a mis-swipe is
always recoverable, it never deletes the S3 object or the row.
"""
import json
import common

ALLOWED = {"keep": "KEPT", "discard": "DISCARDED"}


def lambda_handler(event, context):
    party_id = event["pathParameters"]["partyId"]
    party = common.get_party_item(party_id)
    if not party:
        return common.response(404, {"error": "party not found"})
    if common.photo_lifetime(party, 900) == 0:
        return common.response(410, {"error": "This photo dump has expired."})
    photo_id = event["pathParameters"]["photoId"]
    body = json.loads(event.get("body") or "{}")
    action = body.get("action")

    if action not in ALLOWED:
        return common.response(400, {"error": "action must be 'keep' or 'discard'"})

    new_status = ALLOWED[action]
    common.table().update_item(
        Key={"partyId": party_id, "SK": common.photo_sk(photo_id)},
        UpdateExpression="SET #st = :st",
        ExpressionAttributeNames={"#st": "status"},
        ExpressionAttributeValues={":st": new_status},
    )
    return common.response(200, {"photoId": photo_id, "status": new_status})
