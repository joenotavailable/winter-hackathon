"""
Step Functions Catch target. Records why a pipeline run failed so the
gallery can show "processing failed" instead of silently dropping the photo.
"""
import common


def lambda_handler(event, context):
    party_id = event.get("partyId")
    photo_id = event.get("photoId")
    error = event.get("error", {})

    if party_id and photo_id:
        common.table().update_item(
            Key={"partyId": party_id, "SK": common.photo_sk(photo_id)},
            UpdateExpression="SET #st = :st, lastError = :e",
            ExpressionAttributeNames={"#st": "status"},
            ExpressionAttributeValues={":st": "FAILED", ":e": str(error)[:2000]},
        )
    return event
