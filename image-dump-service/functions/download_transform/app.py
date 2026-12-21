"""
GET /parties/{partyId}/photos/{photoId}/download
    ?format=jpeg|png|webp|original  (default: original)
    &quality=web|high|original      (default: original)
    &pair=true                      (Live Photo -> zip still+video together)

On-demand transform-and-cache: computed once per (format, quality)
combination, then served straight from S3 on every later request. Avoids
pre-generating every combination up front, which is what makes this scale
cheaply as the gallery grows.
"""
import io
import zipfile
import common
from media_delivery import media_url
from image_derivatives import QUALITY_MAX_DIM, ensure_derivative


def lambda_handler(event, context):
    party_id = event["pathParameters"]["partyId"]
    party = common.get_party_item(party_id)
    if not party:
        return common.response(404, {"error": "party not found"})
    if common.photo_lifetime(party, 900) == 0:
        return common.response(410, {"error": "This photo dump has expired."})
    photo_id = event["pathParameters"]["photoId"]
    qs = event.get("queryStringParameters") or {}
    fmt = (qs.get("format") or "original").lower()
    quality = (qs.get("quality") or "original").lower()
    want_pair = (qs.get("pair") or "false").lower() == "true"

    item = common.get_photo_item(party_id, photo_id)
    if not item:
        return common.response(404, {"error": "photo not found"})

    bucket = common.BUCKET_NAME
    s3 = common.s3_client()

    if want_pair and item.get("isLivePhoto") and item.get("pairedPhotoId"):
        other = common.get_photo_item(party_id, item["pairedPhotoId"])
        still_item, video_item = (item, other) if item.get("livePhotoRole") == "image" else (other, item)
        zip_key = common.live_pair_key(party_id, photo_id)
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_STORED) as zf:
            for member in (still_item, video_item):
                obj = s3.get_object(Bucket=bucket, Key=member["originalKey"])
                zf.writestr(member["filename"], obj["Body"].read())
        buf.seek(0)
        s3.put_object(Bucket=bucket, Key=zip_key, Body=buf.getvalue(), ContentType="application/zip")
        url = s3.generate_presigned_url("get_object", Params={"Bucket": bucket, "Key": zip_key}, ExpiresIn=common.photo_lifetime(party, 300))
        return common.response(200, {"downloadUrl": url, "kind": "live_photo_pair", "cached": False})

    if fmt == "original" and quality == "original":
        url = s3.generate_presigned_url(
            "get_object", Params={"Bucket": bucket, "Key": item["originalKey"]}, ExpiresIn=common.photo_lifetime(party, 300)
        )
        return common.response(200, {"downloadUrl": url, "kind": "original", "cached": True})

    if fmt not in ("jpeg", "jpg", "png", "webp") or quality not in QUALITY_MAX_DIM:
        return common.response(400, {"error": "Unsupported image format or quality."})
    cache_key, cached = ensure_derivative(party_id, {**item, "photoId": photo_id}, fmt, quality)
    url = media_url(party, cache_key)
    return common.response(200, {"downloadUrl": url, "kind": "derivative", "cached": cached})
