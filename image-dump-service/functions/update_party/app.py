"""
PUT /parties/{partyId}
Header: X-Host-Secret: <the secret returned at creation>

Host-only edit: title, theme, date, location, canvasState (the Fabric.js
serialized editor state). Any subset of fields may be sent.
"""
import json
import common

EDITABLE_FIELDS = ("title", "theme", "date", "location", "canvasState")


def lambda_handler(event, context):
    party_id = event["pathParameters"]["partyId"]

    if not common.verify_host(party_id, event):
        return common.response(403, {"error": "invalid or missing host secret"})

    body = json.loads(event.get("body") or "{}")
    updates = {k: v for k, v in body.items() if k in EDITABLE_FIELDS}
    if not updates:
        return common.response(400, {"error": "no editable fields in body"})

    # Editing a legacy party never opts it into deletion. Closed albums
    # stay closed, even if the host later edits the invite.
    if "date" in updates:
        party = common.get_party_item(party_id)
        cutoff = common.photo_expiry(party)
        if cutoff is not None and cutoff > common.now_epoch():
            try:
                updates["photoExpiresAt"] = common.event_expiry(updates["date"])
            except (TypeError, ValueError, OverflowError):
                return common.response(400, {"error": "Choose a valid event date and time."})
        elif cutoff is not None and updates["date"] != party.get("date"):
            try:
                if common.event_expiry(updates["date"]) != cutoff:
                    return common.response(409, {"error": "The album has expired. Create a new party to change the date."})
            except (TypeError, ValueError, OverflowError):
                return common.response(400, {"error": "Choose a valid event date and time."})

    expr_names = {f"#{k}": k for k in updates}
    expr_values = {f":{k}": v for k, v in updates.items()}
    update_expr = "SET " + ", ".join(f"#{k} = :{k}" for k in updates)

    common.table().update_item(
        Key={"partyId": party_id, "SK": common.meta_sk()},
        UpdateExpression=update_expr,
        ExpressionAttributeNames=expr_names,
        ExpressionAttributeValues=expr_values,
    )

    return common.response(200, {"partyId": party_id, "updated": list(updates.keys())})
