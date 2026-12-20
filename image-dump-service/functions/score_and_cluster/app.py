"""
Step Functions task 3/3.
- perceptual hash (dHash) + a cheap sharpness proxy
- groups this photo into a burst cluster with any very-similar photo the
  SAME uploader dropped in the last CLUSTER_WINDOW_SECONDS
No Rekognition/face-detection on purpose: a human will swipe through the
cluster and pick the keeper, so this only needs to be good enough to
*order* the stack, not to render a verdict.
"""
import io
import time
from decimal import Decimal
import common
from PIL import Image

CLUSTER_WINDOW_SECONDS = 180
HAMMING_THRESHOLD = 10  # out of 64 bits -> "visually similar enough to be a burst"


def lambda_handler(event, context):
    party_id = event["partyId"]
    photo_id = event["photoId"]

    if not event.get("hasPreview"):
        # Paired video half of a Live Photo: no cluster of its own, it just
        # rides along with pairedPhotoId.
        common.table().update_item(
            Key={"partyId": party_id, "SK": common.photo_sk(photo_id)},
            UpdateExpression="SET #st = :st",
            ExpressionAttributeNames={"#st": "status"},
            ExpressionAttributeValues={":st": "READY"},
        )
        return {"partyId": party_id, "photoId": photo_id, "clusterId": None}

    item = common.get_photo_item(party_id, photo_id)
    obj = common.s3_client().get_object(Bucket=common.BUCKET_NAME, Key=item["previewKey"])
    img = Image.open(io.BytesIO(obj["Body"].read()))

    phash = common.dhash(img)
    sharpness = common.sharpness_score(img)

    cluster_id = photo_id  # default: seed a brand-new cluster
    cutoff = common.now_epoch() - CLUSTER_WINDOW_SECONDS
    resp = common.table().query(
        IndexName="ByUploader",
        KeyConditionExpression="uploaderId = :u AND uploadedAt > :cutoff",
        ExpressionAttributeValues={":u": item["uploaderId"], ":cutoff": cutoff},
    )
    for candidate in resp.get("Items", []):
        if candidate["partyId"] != party_id or candidate["photoId"] == photo_id or not candidate.get("phash"):
            continue
        if common.hamming_distance(phash, candidate["phash"]) <= HAMMING_THRESHOLD:
            cluster_id = candidate.get("clusterId") or candidate["photoId"]
            break

    common.table().update_item(
        Key={"partyId": party_id, "SK": common.photo_sk(photo_id)},
        UpdateExpression="SET phash = :ph, sharpness = :sh, clusterId = :c, #st = :st",
        ExpressionAttributeNames={"#st": "status"},
        ExpressionAttributeValues={":ph": phash, ":sh": Decimal(str(sharpness)), ":c": cluster_id, ":st": "READY"},
    )

    return {"partyId": party_id, "photoId": photo_id, "clusterId": cluster_id}
