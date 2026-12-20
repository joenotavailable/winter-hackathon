"""
GET /parties/{partyId}/photos

Returns the gallery grouped into clusters (bursts), each cluster's
members sorted sharpest-first, ready for a Tinder-style swipe UI on
the frontend. Video-only halves of Live Photos are attached to their
still image's record via pairedPhotoId rather than listed separately.
"""
import common

VISIBLE_STATUSES = {"PREVIEW_READY", "READY", "KEPT", "DISCARDED", "NO_PREVIEW_NEEDED"}


def lambda_handler(event, context):
    party_id = event["pathParameters"]["partyId"]
    party = common.get_party_item(party_id)
    if not party:
        return common.response(404, {"error": "party not found"})
    if common.photo_lifetime(party, 900) == 0:
        return common.response(200, {"partyId": party_id, "photoExpiresAt": common.photo_expiry(party), "clusters": []})

    resp = common.table().query(
        KeyConditionExpression="partyId = :p AND begins_with(SK, :pfx)",
        ExpressionAttributeValues={":p": party_id, ":pfx": "PHOTO#"},
    )
    items = [i for i in resp.get("Items", []) if i.get("status") in VISIBLE_STATUSES]

    clusters = {}
    for item in items:
        if item.get("livePhotoRole") == "video":
            continue  # surfaced through its paired still, not standalone
        cluster_id = item.get("clusterId") or item["photoId"]
        clusters.setdefault(cluster_id, []).append(item)

    out = []
    for cluster_id, members in clusters.items():
        members.sort(key=lambda m: m.get("sharpness") or 0, reverse=True)
        photos = []
        for m in members:
            preview_key = m.get("previewKey")
            preview_url = None
            if preview_key:
                preview_url = common.s3_client().generate_presigned_url(
                    "get_object", Params={"Bucket": common.BUCKET_NAME, "Key": preview_key}, ExpiresIn=common.photo_lifetime(party, 300)
                )
            photos.append({
                "photoId": m["photoId"],
                "status": m.get("status"),
                "previewUrl": preview_url,
                "isLivePhoto": bool(m.get("isLivePhoto") and m.get("pairedPhotoId")),
                "sharpness": m.get("sharpness"),
                "width": m.get("width"),
                "height": m.get("height"),
                "uploadedAt": m.get("uploadedAt"),
            })
        out.append({"clusterId": cluster_id, "count": len(photos), "photos": photos})

    out.sort(key=lambda c: max((p.get("uploadedAt") or 0) for p in c["photos"]), reverse=True)
    return common.response(200, {"partyId": party_id, "photoExpiresAt": common.photo_expiry(party), "clusters": out})
