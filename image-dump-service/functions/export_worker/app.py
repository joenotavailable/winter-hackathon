"""Build stored ZIPs in /tmp, streaming each S3 object with bounded memory."""
import json
import logging
import tempfile
import zipfile

from botocore.exceptions import ClientError
import common
from image_derivatives import ensure_derivative
import photo_exports as exports

log = logging.getLogger(__name__)


def update(job, expression, values, names=None):
    common.table().update_item(
        Key=exports.job_key(job["partyId"], job["exportId"]),
        UpdateExpression=expression,
        ConditionExpression="generation = :generation",
        ExpressionAttributeValues={":generation": job["generation"], **values},
        **({"ExpressionAttributeNames": names} if names else {}),
    )


def members(job, photo_id):
    party_id = job["partyId"]
    item = exports.selected_photo(party_id, photo_id)
    if not item.get("isLivePhoto") or job["mode"] == "still":
        return [(item, False)]
    other_id = item.get("pairedPhotoId")
    if not other_id:
        raise exports.ExportError("A Live Photo is missing its video. Choose Still only to export it.")
    other = exports.selected_photo(party_id, other_id)
    still, video = (item, other) if item.get("livePhotoRole") == "image" else (other, item)
    if still.get("livePhotoRole") != "image" or video.get("livePhotoRole") != "video":
        raise exports.ExportError("This Live Photo pair is incomplete. Choose Still only.")
    return [(video, True)] if job["mode"] == "video" else [(still, False), (video, True)]


def checkpoint(job, context, refresh=True):
    if refresh:
        party = exports.check_active(job["partyId"], job)
        job["_activeUntil"] = min(common.photo_expiry(party) or job["deadlineAt"], job["deadlineAt"])
    elif common.now_epoch() >= job["_activeUntil"]:
        raise exports.ExportError("This photo dump or export has expired.")
    if context and context.get_remaining_time_in_millis() < 15000:
        raise exports.ExportError("This selection took too long. Try fewer photos per ZIP.")


def build(job, context):
    s3 = common.s3_client()
    archive_key = f"derivatives/{job['partyId']}/exports/{job['exportId']}/{job['generation']}.zip"
    source_bytes = written = 0
    names = set()
    # No collection of all photos or ZIP bytes in RAM; disk is capped below.
    with tempfile.TemporaryFile() as archive:
        with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_STORED, allowZip64=True) as zipped:
            for index, photo_id in enumerate(job["photoIds"], 1):
                checkpoint(job, context)
                for item, video in members(job, photo_id):
                    key = item["originalKey"]
                    size = int(s3.head_object(Bucket=common.BUCKET_NAME, Key=key)["ContentLength"])
                    source_bytes += size
                    if source_bytes > exports.MAX_BYTES:
                        raise exports.ExportError("This selection exceeds 1 GB of originals. Try fewer photos per ZIP.")
                    filename = item.get("filename") or key.rsplit("/", 1)[-1]
                    if not video and job["quality"] != "original":
                        key, _ = ensure_derivative(job["partyId"], item, "jpeg", job["quality"])
                        filename = filename.rsplit(".", 1)[0] + ".jpg"
                    filename = "".join(c if ord(c) >= 32 and c not in "/\\" else "_" for c in filename)[:200]
                    name = f"{index:03d}-{filename or 'photo'}"
                    if name in names:
                        name = f"{index:03d}-{len(names):03d}-{filename}"
                    names.add(name)
                    obj = s3.get_object(Bucket=common.BUCKET_NAME, Key=key)
                    try:
                        with zipped.open(name, "w", force_zip64=True) as entry:
                            while True:
                                chunk = obj["Body"].read(1024 * 1024)
                                if not chunk:
                                    break
                                written += len(chunk)
                                if written > exports.MAX_BYTES:
                                    raise exports.ExportError("This ZIP is too large. Try fewer photos.")
                                checkpoint(job, context, refresh=False)
                                entry.write(chunk)
                    finally:
                        obj["Body"].close()
                update(job, "SET completed = :done", {":done": index})
        size = archive.tell()
        checkpoint(job, context)
        archive.seek(0)
        s3.upload_fileobj(archive, common.BUCKET_NAME, archive_key, ExtraArgs={
            "ContentType": "application/zip", "ContentDisposition": 'attachment; filename="party-photos.zip"',
            "ServerSideEncryption": "AES256", "Tagging": "photo-export=true",
        })
    try:
        checkpoint(job, context)
        update(job, "SET #s = :ready, archiveKey = :key, #bytes = :bytes REMOVE leaseUntil, #e",
               {":ready": "ready", ":key": archive_key, ":bytes": size},
               {"#s": "status", "#bytes": "bytes", "#e": "error"})
    except Exception:
        # Expiry may race a running export. Never leave its archive behind.
        s3.delete_object(Bucket=common.BUCKET_NAME, Key=archive_key)
        raise


def process(message, context, receive_count):
    job = exports.get_job(message["partyId"], message["exportId"])
    if not job or job["generation"] != message["generation"] or job["status"] in ("ready", "failed"):
        return
    now = common.now_epoch()
    try:
        common.table().update_item(
            Key=exports.job_key(job["partyId"], job["exportId"]),
            UpdateExpression="SET #s = :processing, leaseUntil = :until, completed = :zero REMOVE #e",
            ConditionExpression="generation = :generation AND (#s = :queued OR #s = :processing) AND (attribute_not_exists(leaseUntil) OR leaseUntil < :now)",
            ExpressionAttributeNames={"#s": "status", "#e": "error"},
            ExpressionAttributeValues={":processing": "processing", ":queued": "queued", ":zero": 0,
                                       ":until": now + exports.LEASE_SECONDS, ":now": now,
                                       ":generation": job["generation"]},
        )
    except ClientError as error:
        if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
            latest = exports.get_job(job["partyId"], job["exportId"])
            if latest and latest["generation"] == job["generation"] and latest["status"] in ("queued", "processing"):
                # Don't acknowledge a duplicate while the owner could still fail.
                raise RuntimeError("Another delivery is processing this export") from error
            return  # Completed or replaced while this delivery was claiming it.
        raise
    try:
        build(job, context)
    except exports.ExportError as error:
        update(job, "SET #s = :failed, #e = :error REMOVE leaseUntil",
               {":failed": "failed", ":error": str(error)}, {"#s": "status", "#e": "error"})
    except Exception:
        log.exception("Export failed: %s", job["exportId"])
        update(job, "SET #s = :state, #e = :error REMOVE leaseUntil",
               {":state": "failed" if receive_count >= 3 else "queued",
                ":error": "Couldn’t build this ZIP. Refresh the gallery or try a smaller selection."},
               {"#s": "status", "#e": "error"})
        raise  # SQS retries transient failures, then moves them to the DLQ.


def lambda_handler(event, context):
    failures = []
    for record in event.get("Records", []):
        try:
            process(json.loads(record["body"]), context, int(record.get("attributes", {}).get("ApproximateReceiveCount", "1")))
        except Exception:
            failures.append({"itemIdentifier": record["messageId"]})
    return {"batchItemFailures": failures}
