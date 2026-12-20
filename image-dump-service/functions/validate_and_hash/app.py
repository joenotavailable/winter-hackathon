"""
Step Functions task 1/3.
- downloads the original bytes
- sniffs the real format (magic bytes, not the extension)
- computes a SHA-256 for EXACT duplicate detection (instant, cheap)
"""
import common
from botocore.exceptions import ClientError


def lambda_handler(event, context):
    party_id = event["partyId"]
    photo_id = event["photoId"]
    item = common.get_photo_item(party_id, photo_id)
    if not item:
        raise ValueError(f"photo item not found: {party_id}/{photo_id}")

    obj = common.s3_client().get_object(Bucket=common.BUCKET_NAME, Key=item["originalKey"])
    data = obj["Body"].read()

    import hashlib
    sha256_hex = hashlib.sha256(data).hexdigest()
    fmt = common.sniff_format(data)

    try:
        common.table().put_item(
            Item={"partyId": party_id, "SK": common.hash_sk(sha256_hex), "photoId": photo_id},
            ConditionExpression="attribute_not_exists(SK)",
        )
        is_duplicate = False
        canonical_photo_id = photo_id
    except ClientError as e:
        if e.response["Error"]["Code"] != "ConditionalCheckFailedException":
            raise
        is_duplicate = True
        existing = common.table().get_item(
            Key={"partyId": party_id, "SK": common.hash_sk(sha256_hex)}
        ).get("Item", {})
        canonical_photo_id = existing.get("photoId", photo_id)

    update_expr = "SET sha256 = :h, #fmt = :f, sizeBytes = :sz, #st = :st"
    values = {
        ":h": sha256_hex,
        ":f": fmt,
        ":sz": len(data),
        ":st": "DUPLICATE" if is_duplicate else "VALIDATED",
    }
    if is_duplicate:
        update_expr += ", canonicalPhotoId = :c"
        values[":c"] = canonical_photo_id

    common.table().update_item(
        Key={"partyId": party_id, "SK": common.photo_sk(photo_id)},
        UpdateExpression=update_expr,
        ExpressionAttributeNames={"#fmt": "format", "#st": "status"},
        ExpressionAttributeValues=values,
    )

    return {
        "partyId": party_id,
        "photoId": photo_id,
        "format": fmt,
        "isDuplicate": is_duplicate,
        "canonicalPhotoId": canonical_photo_id,
    }
