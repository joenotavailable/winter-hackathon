"""
POST /parties/{partyId}/collage
Header: X-Host-Secret
Body:
{
  "collageId": "...",              // from the /collage/presign step, after the PNG upload succeeded
  "templateId": "grid-2x2",
  "slotAssignments": [{"slotId": "slot-1", "photoId": "..."}, ...]
}

Finalizes the record once the browser has already PUT the rendered PNG
to the presigned url -- this call just persists which template and which
kept photos went into it, for the gallery of past collages.
"""
import json
import common


def lambda_handler(event, context):
    party_id = event["pathParameters"]["partyId"]
    if not common.verify_host(party_id, event):
        return common.response(403, {"error": "invalid or missing host secret"})

    body = json.loads(event.get("body") or "{}")
    collage_id = body.get("collageId")
    if not collage_id:
        return common.response(400, {"error": "collageId is required"})

    key = common.collage_key(party_id, collage_id)
    try:
        common.s3_client().head_object(Bucket=common.BUCKET_NAME, Key=key)
    except common.s3_client().exceptions.ClientError:
        return common.response(400, {"error": "upload the PNG to the presigned url before recording it"})

    common.table().put_item(Item={
        "partyId": party_id,
        "SK": common.collage_sk(collage_id),
        "collageId": collage_id,
        "templateId": body.get("templateId"),
        "slotAssignments": body.get("slotAssignments", []),
        "collageKey": key,
        "createdAt": common.now_epoch(),
    })

    return common.response(200, {"collageId": collage_id, "status": "saved"})
