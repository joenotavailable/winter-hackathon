"""POST /parties/{partyId}/exports — enqueue or reuse a selection's ZIP."""
import base64
import json
import os

import boto3
from botocore.exceptions import ClientError
import common
import photo_exports as exports

_sqs = boto3.client("sqs")


def lambda_handler(event, context):
    party_id = event["pathParameters"]["partyId"]
    party = common.get_party_item(party_id)
    if not party:
        return common.response(404, {"error": "party not found"})
    lifetime = common.photo_lifetime(party, exports.CACHE_SECONDS)
    if lifetime == 0:
        return common.response(410, {"error": "This photo dump has expired."})
    try:
        raw = event.get("body") or "{}"
        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw, validate=True).decode("utf-8")
        options = exports.selection(json.loads(raw))
    except (ValueError, TypeError, UnicodeError) as error:
        message = str(error) if isinstance(error, exports.ExportError) else "Invalid export request."
        return common.response(400, {"error": message})

    export_id = exports.selection_id(options)
    now = common.now_epoch()
    job = {**exports.job_key(party_id, export_id), **options,
           "exportId": export_id, "generation": common.new_id(), "status": "queued", "completed": 0,
           "createdAt": now, "deadlineAt": now + min(lifetime, exports.JOB_SECONDS),
           "expiresAt": now + lifetime, "exportTtl": now + lifetime}
    try:
        common.table().put_item(
            Item=job,
            ConditionExpression="attribute_not_exists(SK) OR expiresAt <= :now OR #s = :failed OR (#s <> :ready AND deadlineAt <= :now)",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":now": now, ":failed": "failed", ":ready": "ready"},
        )
    except ClientError as error:
        if error.response["Error"]["Code"] != "ConditionalCheckFailedException":
            raise
        existing = exports.get_job(party_id, export_id)
        if not existing:
            return common.response(409, {"error": "The export changed. Please try again."})
        return common.response(200 if existing["status"] == "ready" else 202, exports.job_response(party, existing))
    try:
        _sqs.send_message(QueueUrl=os.environ["EXPORT_QUEUE_URL"], MessageBody=json.dumps({
            "partyId": party_id, "exportId": export_id, "generation": job["generation"],
        }))
    except Exception:
        common.table().update_item(
            Key=exports.job_key(party_id, export_id),
            UpdateExpression="SET #s = :failed, #e = :error",
            ConditionExpression="generation = :generation",
            ExpressionAttributeNames={"#s": "status", "#e": "error"},
            ExpressionAttributeValues={":failed": "failed", ":error": "Couldn’t queue this export. Please try again.",
                                       ":generation": job["generation"]},
        )
        return common.response(503, {"error": "Couldn’t queue this export. Please try again."})
    return common.response(202, exports.job_response(party, job))
