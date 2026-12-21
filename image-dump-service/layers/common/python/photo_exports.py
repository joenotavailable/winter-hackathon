"""Export job contract shared by the HTTP handlers and SQS worker."""
import hashlib
import json
import re

import common

MAX_PHOTOS = 500
MAX_BYTES = 1024 ** 3
JOB_SECONDS = 2 * 60 * 60
CACHE_SECONDS = 24 * 60 * 60
LEASE_SECONDS = 360  # Longer than the worker's 300-second timeout.


class ExportError(ValueError):
    """A permanent error the caller can fix, rather than a retryable AWS error."""


def job_key(party_id, export_id):
    return {"partyId": party_id, "SK": f"EXPORT#{export_id}"}


def get_job(party_id, export_id):
    return common.table().get_item(Key=job_key(party_id, export_id), ConsistentRead=True).get("Item")


def selection(body):
    if not isinstance(body, dict):
        raise ExportError("Send a photo selection.")
    ids = body.get("photoIds")
    if not isinstance(ids, list) or not 1 <= len(ids) <= MAX_PHOTOS:
        raise ExportError(f"Select between 1 and {MAX_PHOTOS} photos per ZIP.")
    if any(not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", value) for value in ids):
        raise ExportError("Invalid photo ID.")
    if len(set(ids)) != len(ids):
        raise ExportError("Select each photo only once.")
    quality, mode = body.get("quality", "original"), body.get("mode", "still")
    if quality not in ("original", "high", "web") or mode not in ("still", "pair", "video"):
        raise ExportError("Unsupported export quality or mode.")
    if mode != "still" and quality != "original":
        raise ExportError("Photo + video and video exports require original quality.")
    return {"photoIds": ids, "quality": quality, "mode": mode}


def selection_id(options):
    # Order matters: filenames preserve the user's selected order.
    encoded = json.dumps({"version": 1, **options}, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(encoded.encode()).hexdigest()


def selected_photo(party_id, photo_id):
    item = common.get_photo_item(party_id, photo_id)
    visible = {"READY", "PREVIEW_READY", "KEPT", "DISCARDED", "NO_PREVIEW_NEEDED"}
    if not item or item.get("status") not in visible or not item.get("originalKey"):
        raise ExportError("A selected photo is unavailable. Refresh the gallery and try again.")
    # Never accept a caller-supplied storage key or another party's media.
    if not item["originalKey"].startswith(f"originals/{party_id}/{photo_id}/"):
        raise ExportError("A selected photo is unavailable.")
    return {**item, "photoId": photo_id}


def check_active(party_id, job):
    party = common.get_party_item(party_id)
    if not party or common.photo_lifetime(party, CACHE_SECONDS) == 0:
        raise ExportError("This photo dump has expired.")
    if common.now_epoch() >= int(job["deadlineAt"]):
        raise ExportError("This export timed out. Please try again.")
    return party


def job_response(party, job):
    now = common.now_epoch()
    state = job["status"]
    if state in ("queued", "processing") and now >= int(job["deadlineAt"]):
        state = "failed"
    if now >= int(job["expiresAt"]):
        state = "expired"
    result = {"exportId": job["exportId"], "status": state,
              "completed": int(job.get("completed", 0)), "total": len(job["photoIds"])}
    if state in ("failed", "expired"):
        result["error"] = job.get("error") or "This export expired or timed out. Please try again."
    if state == "ready":
        lifetime = min(common.photo_lifetime(party, 300), int(job["expiresAt"]) - now)
        if lifetime <= 0:
            raise ExportError("This photo dump has expired.")
        result.update(downloadUrl=common.s3_client().generate_presigned_url(
            "get_object", Params={"Bucket": common.BUCKET_NAME, "Key": job["archiveKey"],
                                  "ResponseContentDisposition": 'attachment; filename="party-photos.zip"'},
            ExpiresIn=lifetime), downloadExpiresAt=now + lifetime, bytes=int(job["bytes"]))
    return result
