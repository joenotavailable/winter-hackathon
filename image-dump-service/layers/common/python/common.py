"""
Shared helpers for the party photo-dump pipeline.
Packaged as a Lambda Layer (pure python, no native deps) so every
function can `import common` without duplicating this code.
"""
import os
import time
import uuid
import json
import hashlib
import boto3
from botocore.config import Config

TABLE_NAME = os.environ.get("TABLE_NAME", "")
BUCKET_NAME = os.environ.get("BUCKET_NAME", "")

_dynamodb = boto3.resource("dynamodb")
# The legacy global S3 hostname rejects PUTs to newer Regions such as
# ap-south-2. The hostname must be set before signing, for GETs as well.
_region = os.environ.get("AWS_REGION") or boto3.Session().region_name
_s3 = boto3.client(
    "s3",
    region_name=_region,
    endpoint_url=f"https://s3.{_region}.amazonaws.com" if _region else None,
    config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}),
)


def table():
    return _dynamodb.Table(TABLE_NAME)


def s3_client():
    return _s3


def new_id() -> str:
    return uuid.uuid4().hex


def now_epoch() -> int:
    return int(time.time())


# ---- S3 key layout -------------------------------------------------------
# originals/{partyId}/{photoId}/{filename}
# derivatives/{partyId}/{photoId}/preview.jpg
# derivatives/{partyId}/{photoId}/{format}_{quality}.{ext}
# derivatives/{partyId}/{photoId}/live_pair.zip

def original_key(party_id: str, photo_id: str, filename: str) -> str:
    safe_name = filename.replace("/", "_")
    return f"originals/{party_id}/{photo_id}/{safe_name}"


def preview_key(party_id: str, photo_id: str) -> str:
    return f"derivatives/{party_id}/{photo_id}/preview.jpg"


def derivative_key(party_id: str, photo_id: str, fmt: str, quality: str) -> str:
    ext = {"jpeg": "jpg", "jpg": "jpg", "png": "png", "webp": "webp"}.get(fmt.lower(), fmt.lower())
    return f"derivatives/{party_id}/{photo_id}/{fmt.lower()}_{quality.lower()}.{ext}"


def live_pair_key(party_id: str, photo_id: str) -> str:
    return f"derivatives/{party_id}/{photo_id}/live_pair.zip"


def collage_key(party_id: str, collage_id: str) -> str:
    return f"derivatives/{party_id}/collage/{collage_id}.png"


# ---- DynamoDB item keys ---------------------------------------------------
# Single-table design, partitioned by partyId.
#   SK "PHOTO#<photoId>"       -> the photo/video asset record
#   SK "HASH#<sha256>"         -> exact-duplicate lock (one per unique file)
#   SK "ASSET#<assetId>"       -> temporary marker used to pair a Live Photo's
#                                  still + video while only one half has
#                                  arrived yet
#   SK "META"                  -> the party/invite record (title, theme,
#                                  canvasState, hostSecretHash, date, location)
#   SK "RSVP#<guestId>"        -> one guest's RSVP (name, status, plusOnes)
#   SK "COLLAGE#<collageId>"   -> a saved, exported collage

def photo_sk(photo_id: str) -> str:
    return f"PHOTO#{photo_id}"


def hash_sk(sha256_hex: str) -> str:
    return f"HASH#{sha256_hex}"


def asset_sk(asset_id: str) -> str:
    return f"ASSET#{asset_id}"


def meta_sk() -> str:
    return "META"


def rsvp_sk(guest_id: str) -> str:
    return f"RSVP#{guest_id}"


def collage_sk(collage_id: str) -> str:
    return f"COLLAGE#{collage_id}"


def get_photo_item(party_id: str, photo_id: str):
    resp = table().get_item(Key={"partyId": party_id, "SK": photo_sk(photo_id)})
    return resp.get("Item")


def get_party_item(party_id: str):
    resp = table().get_item(Key={"partyId": party_id, "SK": meta_sk()}, ConsistentRead=True)
    return resp.get("Item")


# ---- lightweight host auth ------------------------------------------------
# No Cognito here on purpose -- same reasoning as the guest-id header: a
# party host is a one-off role for a weekend, not a durable account. The
# raw secret is handed to the creator once and never stored; only its hash
# lives in DynamoDB.

def hash_secret(raw_secret: str) -> str:
    return hashlib.sha256(raw_secret.encode("utf-8")).hexdigest()


def host_secret_from(event) -> str:
    headers = event.get("headers") or {}
    return headers.get("x-host-secret") or headers.get("X-Host-Secret") or ""


def verify_host(party_id: str, event) -> bool:
    item = get_party_item(party_id)
    if not item:
        return False
    provided = host_secret_from(event)
    if not provided:
        return False
    return hash_secret(provided) == item.get("hostSecretHash")


# ---- perceptual hash + sharpness (pure Pillow, no numpy/opencv) ----------
def dhash(image, hash_size: int = 8) -> str:
    """Classic difference hash. Returns a hex string of hash_size*hash_size bits."""
    img = image.convert("L").resize((hash_size + 1, hash_size), )
    pixels = list(img.getdata())
    bits = []
    for row in range(hash_size):
        row_pixels = pixels[row * (hash_size + 1):(row + 1) * (hash_size + 1)]
        for col in range(hash_size):
            bits.append(1 if row_pixels[col] > row_pixels[col + 1] else 0)
    value = 0
    for b in bits:
        value = (value << 1) | b
    return format(value, f"0{hash_size * hash_size // 4}x")


def hamming_distance(hash_a: str, hash_b: str) -> int:
    return bin(int(hash_a, 16) ^ int(hash_b, 16)).count("1")


def sharpness_score(image) -> float:
    """Cheap, dependency-light sharpness proxy: edge energy from Pillow's
    built-in edge filter. Higher = sharper. Good enough to *order* a burst
    of near-duplicates; not meant to be a perceptual-quality verdict."""
    from PIL import ImageFilter
    gray = image.convert("L")
    edges = gray.filter(ImageFilter.FIND_EDGES)
    data = edges.getdata()
    n = len(data)
    if n == 0:
        return 0.0
    mean = sum(data) / n
    variance = sum((p - mean) ** 2 for p in data) / n
    return round(variance, 2)


# ---- format sniffing (magic bytes, not just the file extension) ---------
def sniff_format(data: bytes) -> str:
    if data[:2] == b"\xff\xd8":
        return "jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[4:8] == b"ftyp":
        brand = data[8:12]
        if brand in (b"heic", b"heix", b"hevc", b"heim", b"heis", b"mif1", b"msf1"):
            return "heic"
        # qt/mp4-family brands -> this is the video half of a Live Photo
        return "mov"
    if data[:4] == b"GIF8":
        return "gif"
    return "unknown"


def is_video_format(fmt: str) -> bool:
    return fmt in ("mov", "mp4")


# ---- API Gateway (HTTP API) response helper ------------------------------
CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,X-Guest-Id,X-Host-Secret",
    "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
}


def response(status: int, body) -> dict:
    return {
        "statusCode": status,
        "headers": {**CORS_HEADERS, "Content-Type": "application/json"},
        "body": json.dumps(body, default=str),
    }


def guest_id_from(event) -> str:
    headers = event.get("headers") or {}
    return headers.get("x-guest-id") or headers.get("X-Guest-Id") or "anonymous"


# Only META records created after the retention rollout carry these fields.
def event_expiry(value):
    from datetime import datetime, timezone
    event = datetime.fromisoformat(value)
    # Legacy clients sent wall time without an offset. Updated clients send UTC.
    if event.tzinfo is None:
        event = event.replace(tzinfo=timezone.utc)
    return int(event.timestamp()) + 10 * 86400


def photo_expiry(party):
    return int(party["photoExpiresAt"]) if party and "photoExpiresAt" in party else None


def photo_lifetime(party, maximum):
    cutoff = photo_expiry(party)
    if cutoff is None:
        return maximum
    return max(0, min(maximum, cutoff - now_epoch()))
