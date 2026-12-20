"""
GET /parties/{partyId}/rsvp
Header: X-Host-Secret: <the secret returned at creation>

Host-only: full guest list + a summary the invite editor can show
("18 yes, 3 maybe, 42 people with plus-ones").
"""
import common


def lambda_handler(event, context):
    party_id = event["pathParameters"]["partyId"]
    if not common.verify_host(party_id, event):
        return common.response(403, {"error": "invalid or missing host secret"})

    resp = common.table().query(
        KeyConditionExpression="partyId = :p AND begins_with(SK, :pfx)",
        ExpressionAttributeValues={":p": party_id, ":pfx": "RSVP#"},
    )
    items = resp.get("Items", [])

    summary = {"yes": 0, "no": 0, "maybe": 0, "totalHeadcount": 0}
    guests = []
    for item in items:
        status = item.get("status", "maybe")
        plus_ones = item.get("plusOnes", 0) or 0
        summary[status] = summary.get(status, 0) + 1
        if status == "yes":
            summary["totalHeadcount"] += 1 + plus_ones
        guests.append({
            "guestId": item["guestId"],
            "name": item.get("name"),
            "status": status,
            "plusOnes": plus_ones,
            "respondedAt": item.get("respondedAt"),
        })

    guests.sort(key=lambda g: g.get("respondedAt") or 0, reverse=True)
    return common.response(200, {"partyId": party_id, "summary": summary, "guests": guests})
