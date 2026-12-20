"""
Step Functions task 2/3.
Makes a universally-viewable JPEG preview from whatever format the
original is (HEIC in particular can't be rendered inline by Chrome/
Firefox, only Safari). Video halves of a Live Photo have no still
preview generated here -- they ride along with their paired image.
"""
import io
import common

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except ImportError:
    # Only needed when a HEIC/HEIF original actually shows up; requirements.txt
    # for this function pins pillow-heif, this guard just keeps local testing
    # of non-HEIC paths simple.
    pass

from PIL import Image

MAX_PREVIEW_DIM = 1600


def lambda_handler(event, context):
    party_id = event["partyId"]
    photo_id = event["photoId"]
    fmt = event["format"]

    if common.is_video_format(fmt):
        common.table().update_item(
            Key={"partyId": party_id, "SK": common.photo_sk(photo_id)},
            UpdateExpression="SET #st = :st",
            ExpressionAttributeNames={"#st": "status"},
            ExpressionAttributeValues={":st": "NO_PREVIEW_NEEDED"},
        )
        return {"partyId": party_id, "photoId": photo_id, "format": fmt, "hasPreview": False}

    item = common.get_photo_item(party_id, photo_id)
    obj = common.s3_client().get_object(Bucket=common.BUCKET_NAME, Key=item["originalKey"])
    img = Image.open(io.BytesIO(obj["Body"].read()))
    img = img.convert("RGB")
    img.thumbnail((MAX_PREVIEW_DIM, MAX_PREVIEW_DIM))

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    buf.seek(0)

    key = common.preview_key(party_id, photo_id)
    common.s3_client().put_object(Bucket=common.BUCKET_NAME, Key=key, Body=buf.getvalue(), ContentType="image/jpeg")

    common.table().update_item(
        Key={"partyId": party_id, "SK": common.photo_sk(photo_id)},
        UpdateExpression="SET previewKey = :pk, width = :w, height = :h, #st = :st",
        ExpressionAttributeNames={"#st": "status"},
        ExpressionAttributeValues={":pk": key, ":w": img.width, ":h": img.height, ":st": "PREVIEW_READY"},
    )

    return {"partyId": party_id, "photoId": photo_id, "format": fmt, "hasPreview": True}
