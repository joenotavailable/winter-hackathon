"""Remove only expired, opted-in party photos. Invites and RSVPs stay."""
import common

# Allow previously signed writes and in-flight image transformations to settle.
GRACE_SECONDS = 15 * 60


def rows(**query):
    while True:
        page = common.table().query(**query)
        yield from page.get("Items", [])
        if not page.get("LastEvaluatedKey"):
            return
        query["ExclusiveStartKey"] = page["LastEvaluatedKey"]


def purge(party_id, before):
    # The sparse index is eventually consistent. Recheck the authoritative
    # event time before removing anything in case the host rescheduled.
    party = common.get_party_item(party_id)
    cutoff = common.photo_expiry(party)
    if cutoff is None or cutoff > before or party.get("photoCleanup") != "pending":
        return False

    s3 = common.s3_client()
    for folder in ("originals", "derivatives"):
        prefix = f"{folder}/{party_id}/"
        for page in s3.get_paginator("list_objects_v2").paginate(Bucket=common.BUCKET_NAME, Prefix=prefix):
            keys = [
                {"Key": obj["Key"]} for obj in page.get("Contents", [])
                if not obj["Key"].startswith(f"derivatives/{party_id}/collage/")
            ]
            if keys:
                result = s3.delete_objects(Bucket=common.BUCKET_NAME, Delete={"Objects": keys, "Quiet": True})
                if result.get("Errors"):
                    raise RuntimeError("S3 could not remove every expired file")

    with common.table().batch_writer() as batch:
        for item in rows(KeyConditionExpression="partyId = :p",
                         ExpressionAttributeValues={":p": party_id},
                         ProjectionExpression="SK", ConsistentRead=True):
            if item["SK"].startswith(("PHOTO#", "HASH#", "ASSET#", "EXPORT#")):
                batch.delete_item(Key={"partyId": party_id, "SK": item["SK"]})
    # Only drop the queue flag on success. Partial failures retry next run.
    common.table().update_item(
        Key={"partyId": party_id, "SK": common.meta_sk()},
        UpdateExpression="REMOVE photoCleanup",
        ConditionExpression="photoExpiresAt = :deadline",
        ExpressionAttributeValues={":deadline": cutoff},
    )
    return True


def lambda_handler(event, context):
    before = common.now_epoch() - GRACE_SECONDS
    cleaned = failures = 0
    for item in rows(IndexName="ExpiringAlbums",
                     KeyConditionExpression="photoCleanup = :state AND photoExpiresAt <= :before",
                     ExpressionAttributeValues={":state": "pending", ":before": before}):
        if item["SK"] != common.meta_sk():
            continue
        try:
            cleaned += int(purge(item["partyId"], before))
        except Exception:
            failures += 1
    if failures:
        raise RuntimeError(f"Cleanup failed for {failures} albums")
    return {"cleaned": cleaned}
