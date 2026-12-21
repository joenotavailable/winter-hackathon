"""Shared on-demand image transforms used by downloads and batch exports."""
import io

import common
from botocore.exceptions import ClientError
from PIL import Image

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except ImportError:
    pass

QUALITY_MAX_DIM = {"web": 1080, "high": 2048, "original": None}


def ensure_derivative(party_id, item, fmt, quality):
    key = common.derivative_key(party_id, item["photoId"], fmt, quality)
    s3 = common.s3_client()
    try:
        s3.head_object(Bucket=common.BUCKET_NAME, Key=key)
        return key, True
    except ClientError as error:
        if error.response["Error"]["Code"] not in ("404", "NoSuchKey", "NotFound"):
            raise

    obj = s3.get_object(Bucket=common.BUCKET_NAME, Key=item["originalKey"])
    try:
        with Image.open(io.BytesIO(obj["Body"].read())) as source:
            image = source.convert("RGB")
    finally:
        obj["Body"].close()
    with image:
        maximum = QUALITY_MAX_DIM[quality]
        if maximum:
            image.thumbnail((maximum, maximum))
        pillow_format = {"jpeg": "JPEG", "jpg": "JPEG", "png": "PNG", "webp": "WEBP"}[fmt]
        output = io.BytesIO()
        image.save(output, format=pillow_format, quality=90)
    content_type = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}[pillow_format]
    s3.put_object(Bucket=common.BUCKET_NAME, Key=key, Body=output.getvalue(), ContentType=content_type)
    return key, False
