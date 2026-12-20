"""
POST /parties/{partyId}/collage/presign
Header: X-Host-Secret

The collage is rendered client-side (canvas.toDataURL/toBlob in the
editor), exactly like the invite -- this just hands back a presigned PUT
so the browser can push the finished PNG straight to S3, the same
pattern presign_upload uses for raw photos.
"""
import common


def lambda_handler(event, context):
    party_id = event["pathParameters"]["partyId"]
    if not common.verify_host(party_id, event):
        return common.response(403, {"error": "invalid or missing host secret"})

    collage_id = common.new_id()
    key = common.collage_key(party_id, collage_id)
    upload_url = common.s3_client().generate_presigned_url(
        "put_object",
        Params={"Bucket": common.BUCKET_NAME, "Key": key, "ContentType": "image/png"},
        ExpiresIn=900,
    )
    return common.response(200, {"collageId": collage_id, "uploadUrl": upload_url, "key": key})
