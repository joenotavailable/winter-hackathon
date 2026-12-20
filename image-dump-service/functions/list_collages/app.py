"""
GET /parties/{partyId}/collage

Public: anyone with the link can browse the collages made so far,
same spirit as the photo gallery.
"""
import common


def lambda_handler(event, context):
    party_id = event["pathParameters"]["partyId"]
    resp = common.table().query(
        KeyConditionExpression="partyId = :p AND begins_with(SK, :pfx)",
        ExpressionAttributeValues={":p": party_id, ":pfx": "COLLAGE#"},
    )
    items = resp.get("Items", [])
    out = []
    for item in items:
        url = common.s3_client().generate_presigned_url(
            "get_object", Params={"Bucket": common.BUCKET_NAME, "Key": item["collageKey"]}, ExpiresIn=300
        )
        out.append({
            "collageId": item["collageId"],
            "templateId": item.get("templateId"),
            "imageUrl": url,
            "createdAt": item.get("createdAt"),
        })
    out.sort(key=lambda c: c.get("createdAt") or 0, reverse=True)
    return common.response(200, {"partyId": party_id, "collages": out})
