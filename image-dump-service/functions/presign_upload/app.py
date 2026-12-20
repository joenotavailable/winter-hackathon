"""
POST /parties/{partyId}/photos/presign

Issues a short-lived presigned S3 PUT url so the guest's browser/phone
uploads the file DIRECTLY to S3 (never through this Lambda's payload
limit), and writes the initial metadata row.

Body JSON:
{
  "filename": "IMG_0512.HEIC",
  "contentType": "image/heic",
  "assetId": "optional-apple-content-identifier",   // present for Live Photo halves
  "livePhotoRole": "image" | "video"                // omit for a normal photo
}
"""
import json
import common


def lambda_handler(event, context):
    party_id = event["pathParameters"]["partyId"]
    party = common.get_party_item(party_id)
    if not party:
        return common.response(404, {"error": "party not found"})
    if common.photo_lifetime(party, 900) == 0:
        return common.response(410, {"error": "This photo dump has expired."})
    body = json.loads(event.get("body") or "{}")

    filename = body.get("filename", "upload.bin")
    content_type = body.get("contentType", "application/octet-stream")
    asset_id = body.get("assetId")
    live_role = body.get("livePhotoRole")
    guest_id = common.guest_id_from(event)

    photo_id = common.new_id()
    key = common.original_key(party_id, photo_id, filename)

    upload_url = common.s3_client().generate_presigned_url(
        "put_object",
        Params={"Bucket": common.BUCKET_NAME, "Key": key, "ContentType": content_type},
        ExpiresIn=common.photo_lifetime(party, 900),
    )

    item = {
        "partyId": party_id,
        "SK": common.photo_sk(photo_id),
        "photoId": photo_id,
        "status": "UPLOADING",
        "uploaderId": guest_id,
        "filename": filename,
        "contentType": content_type,
        "originalKey": key,
        "uploadedAt": common.now_epoch(),
        "isLivePhoto": bool(asset_id),
        "livePhotoRole": live_role,
        "assetId": asset_id,
        "pairedPhotoId": None,
    }
    common.table().put_item(Item=item)

    # Try to pair with the other half of a Live Photo (image <-> video)
    if asset_id:
        marker_key = common.asset_sk(asset_id)
        existing = common.table().get_item(Key={"partyId": party_id, "SK": marker_key}, ConsistentRead=True).get("Item")
        if existing and existing.get("photoId") != photo_id:
            other_id = existing["photoId"]
            common.table().update_item(
                Key={"partyId": party_id, "SK": common.photo_sk(photo_id)},
                UpdateExpression="SET pairedPhotoId = :p",
                ExpressionAttributeValues={":p": other_id},
            )
            common.table().update_item(
                Key={"partyId": party_id, "SK": common.photo_sk(other_id)},
                UpdateExpression="SET pairedPhotoId = :p",
                ExpressionAttributeValues={":p": photo_id},
            )
        else:
            common.table().put_item(Item={"partyId": party_id, "SK": marker_key, "photoId": photo_id})

    return common.response(200, {"photoId": photo_id, "uploadUrl": upload_url, "key": key})
