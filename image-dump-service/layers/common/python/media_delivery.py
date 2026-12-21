"""CloudFront private media URLs. Only preview and resize functions get kms:Sign."""
import base64
import json
import os
import re
from functools import lru_cache

import boto3
import common


def _encode(data):
    return base64.b64encode(data).decode("ascii").translate(str.maketrans("+/=", "-~_"))


@lru_cache(maxsize=1)
def _kms():
    return boto3.client("kms")


@lru_cache(maxsize=256)
def _ticket(resource, expires, key_id, public_id):
    # The signature covers the exact compact policy bytes sent to CloudFront.
    policy = json.dumps({"Statement": [{
        "Resource": resource,
        "Condition": {"DateLessThan": {"AWS:EpochTime": expires}},
    }]}, separators=(",", ":")).encode("utf-8")
    signed = _kms().sign(KeyId=key_id, Message=policy, MessageType="RAW",
                         SigningAlgorithm="RSASSA_PKCS1_V1_5_SHA_256")
    return (f"Policy={_encode(policy)}&Signature={_encode(signed['Signature'])}"
            f"&Key-Pair-Id={public_id}&Hash-Algorithm=SHA256")


def media_url(party, key):
    now = common.now_epoch()
    cutoff = common.photo_expiry(party)
    if cutoff is not None and cutoff <= now:
        raise ValueError("Album has expired")
    domain = os.environ.get("MEDIA_CDN_DOMAIN")
    if not domain:  # Local development and stacks without the distribution.
        return common.s3_client().generate_presigned_url(
            "get_object", Params={"Bucket": common.BUCKET_NAME, "Key": key},
            ExpiresIn=common.photo_lifetime(party, 300),
        )

    match = re.fullmatch(
        r"derivatives/([a-zA-Z0-9_-]+)/([a-zA-Z0-9_-]+)/(preview\.jpg|(?:jpeg|jpg|png|webp)_(?:web|high|original)\.(?:jpg|png|webp))",
        key,
    )
    if not match or match[1] != party["partyId"]:
        raise ValueError("Unsupported media key")

    # Stable for one minute across workers. One ticket covers the same
    # album's previews, never originals, other albums or full-size variants.
    expires = now - now % 60 + 300
    if cutoff is not None:
        expires = min(expires, cutoff)
    url = f"https://{domain}/{key}"
    resource = f"https://{domain}/derivatives/{match[1]}/*/preview.jpg" if match[3] == "preview.jpg" else url
    ticket = _ticket(resource, expires, os.environ["MEDIA_KMS_KEY"], os.environ["MEDIA_PUBLIC_KEY"])
    return f"{url}?{ticket}"
