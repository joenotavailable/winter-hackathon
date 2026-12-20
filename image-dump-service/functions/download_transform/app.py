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

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except ImportError:
    pass

from PIL import Image

QUALITY_MAX_DIM = {"web": 1080, "high": 2048, "original": None}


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

    cache_key = common.derivative_key(party_id, photo_id, fmt, quality)
    try:
        s3.head_object(Bucket=bucket, Key=cache_key)
        url = s3.generate_presigned_url("get_object", Params={"Bucket": bucket, "Key": cache_key}, ExpiresIn=common.photo_lifetime(party, 300))
        return common.response(200, {"downloadUrl": url, "kind": "derivative", "cached": True})
    except s3.exceptions.ClientError:
        pass  # cache miss, compute below

    obj = s3.get_object(Bucket=bucket, Key=item["originalKey"])
    img = Image.open(io.BytesIO(obj["Body"].read())).convert("RGB")
    max_dim = QUALITY_MAX_DIM.get(quality)
    if max_dim:
        img.thumbnail((max_dim, max_dim))

    pillow_format = {"jpeg": "JPEG", "jpg": "JPEG", "png": "PNG", "webp": "WEBP"}.get(fmt, "JPEG")
    content_type = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}[pillow_format]

    buf = io.BytesIO()
    img.save(buf, format=pillow_format, quality=90)
    buf.seek(0)
    s3.put_object(Bucket=bucket, Key=cache_key, Body=buf.getvalue(), ContentType=content_type)

    url = s3.generate_presigned_url("get_object", Params={"Bucket": bucket, "Key": cache_key}, ExpiresIn=common.photo_lifetime(party, 300))
    return common.response(200, {"downloadUrl": url, "kind": "derivative", "cached": False})
