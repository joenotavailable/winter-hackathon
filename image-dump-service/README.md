# Party Platform Backend (WinterHacks)

A deployable AWS SAM project covering the whole backend: invite creation +
RSVP, resumable mobile photo-dump uploads with exact + near-duplicate
detection, Tinder-style burst curation, on-demand format/quality downloads
(including Live Photo pairs), and a collage-record API. Everything shares
one DynamoDB table keyed by `partyId`, so the invite, the RSVP list, the
gallery, and the collages are all just different views of the same party.

## Why these services (and not others)

| Need | Service | Why |
|---|---|---|
| Direct mobile upload, no size limit through Lambda | S3 presigned PUT | Browser/phone uploads straight to S3; API Gateway/Lambda payload limits never come into play |
| Guest identity, no signup | *(left to the invite/RSVP module)* | This module accepts an `X-Guest-Id` header; wire it to Cognito unauth identity or a simple client-generated id from the other module |
| Absorb upload bursts after the party | S3 event -> SQS (+DLQ) -> dispatcher Lambda | Buffers and retries instead of losing events if everything lands at once |
| Visible, retryable processing pipeline | Step Functions (STANDARD) | Each stage (validate -> preview -> hash/cluster) is inspectable in the console, which is also handy for your demo video |
| Metadata | DynamoDB, single-table, pay-per-request | No capacity planning, scales to zero cost between bursts |
| Exact duplicate detection | SHA-256 + conditional DynamoDB put | Free, instant, no extra service |
| Near-duplicate / burst clustering | dHash + Hamming distance, pure Pillow | Good enough for party-sized photo sets; deliberately **not** Bedrock embeddings + OpenSearch -- those add real cost floors (OpenSearch Serverless) and model-access approval delays (Bedrock) that are a bad bet against a <36h deadline |
| "Which shot is better" signal | A cheap edge-energy sharpness score | Deliberately **not** Rekognition face detection -- a human swipes and decides, so this only needs to *order* the stack, not deliver a verdict |
| Download in any format/quality | CloudFront-pattern on-demand transform, cached in S3 | Computes once per (format, quality) combo on first request, serves cached after -- avoids pre-generating every combination up front |

## What's deliberately out of scope here

- Party creation / invite / RSVP (that's the other module).
- The invite/collage **editor UI** itself (React + Fabric.js) — this project is backend only.
- Auth beyond a guest-id header for guests and a host-secret header for the host (see below) — no Cognito, deliberately, for the same "no account needed" reasons as the photo module.
- CloudFront in front of the API/bucket — add it before your demo if you want edge caching; the Lambda-side logic doesn't change.
- True "re-animate as a Live Photo in Camera Roll" on download — see the Live Photo section below, this is a real platform limitation, not something missing from the code.

## Deploy

Prerequisites: [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html), Python 3.12, an AWS account with credentials configured (`aws configure`).

```bash
cd image-dump-service
sam build --use-container   # --use-container matters: pillow-heif has native
                             # extensions that must be built for Lambda's
                             # manylinux environment, not your laptop's OS
sam deploy --guided \
  --parameter-overrides PartyBucketName=party-photos-<something-unique>
```

`sam deploy --guided` walks you through stack name, region, and confirms
IAM changes. It saves your answers to `samconfig.toml` so later deploys are
just `sam deploy`.

After deploy, grab `ApiUrl` from the stack outputs.

## Parties, RSVP and collage API

### Create a party (host)
```
POST /parties
Body: {"title": "...", "theme": "winter-fairylights", "date": "2026-12-24T19:00:00+05:30", "location": "..."}
-> {"partyId": "...", "hostSecret": "...", "shareLink": "/p/{partyId}"}
```
`hostSecret` is returned **exactly once** here — only its hash is stored.
The host's browser must keep it (e.g. localStorage) and send it as
`X-Host-Secret` on every edit/RSVP-list/collage-record call below.

### Read / edit the invite
```
GET /parties/{partyId}                         (public, no auth)
PUT /parties/{partyId}                         (needs X-Host-Secret)
Body (PUT): any of {title, theme, date, location, canvasState}
```
`canvasState` is the Fabric.js `toJSON()` output from the editor — stored
as-is and handed back as-is on `GET`, so the frontend editor owns its own
shape.

### RSVP
```
POST /parties/{partyId}/rsvp                   Header: X-Guest-Id
Body: {"name": "Priya", "status": "yes"|"no"|"maybe", "plusOnes": 1}

GET  /parties/{partyId}/rsvp                   Header: X-Host-Secret
-> {"summary": {"yes": N, "no": N, "maybe": N, "totalHeadcount": N}, "guests": [...]}
```
Idempotent per guest — resubmitting just updates that guest's own row.

### Collage
```
POST /parties/{partyId}/collage/presign        Header: X-Host-Secret
-> {"collageId": "...", "uploadUrl": "...", "key": "derivatives/.../collage/....png"}

PUT <uploadUrl> with the rendered PNG bytes (client-side canvas export)

POST /parties/{partyId}/collage                Header: X-Host-Secret
Body: {"collageId": "...", "templateId": "grid-2x2", "slotAssignments": [{"slotId": "...", "photoId": "..."}]}

GET  /parties/{partyId}/collage                (public, no auth)
-> {"collages": [{"collageId", "templateId", "imageUrl", "createdAt"}]}
```
The collage image itself is rendered **client-side** (same canvas editor,
`toDataURL()`/`toBlob()`), not server-side — keeps this module light,
matching the photo module's own on-demand/computed-once-cached philosophy.

### Theme/template assets
Not a Lambda at all — `templates.json` + images are plain files you can
upload to `s3://<bucket>/assets/templates/` after deploy. Public reads for
this prefix are disabled by default to respect account-level S3 Block Public
Access. Set `EnablePublicTemplateAssets=true` only if the account permits
public bucket policies. The current frontend uses hardcoded templates, so it
does not need this policy. Add a CloudFront distribution in front later if
desired.

## API

All endpoints are under `{ApiUrl}`.

### 1. Request an upload URL
```
POST /parties/{partyId}/photos/presign
Headers: X-Guest-Id: <any client-generated id>
Body: {"filename": "IMG_0512.HEIC", "contentType": "image/heic"}
-> {"photoId": "...", "uploadUrl": "https://...", "key": "originals/..."}
```
PUT the raw file bytes to `uploadUrl`. That upload triggers the processing
pipeline automatically (S3 event -> SQS -> Step Functions).

**Live Photo pair:** send the still and the video as two presign calls that
share the same `assetId` (the Apple content-identifier your client extracts
from the exported pair), with `livePhotoRole` set to `"image"` or `"video"`
on each. The two records link themselves together (`pairedPhotoId`) as soon
as both have been presigned.

### 2. List the gallery (grouped into swipeable clusters)
```
GET /parties/{partyId}/photos
-> {"clusters": [{"clusterId": "...", "photos": [{"photoId", "previewUrl", "sharpness", ...}]}]}
```
Each cluster's `photos` array is sorted sharpest-first -- a good default
order for a swipe stack. A cluster of size 1 is just a normal, non-burst
photo.

### 3. Swipe keep/discard
```
POST /parties/{partyId}/photos/{photoId}/swipe
Body: {"action": "keep"}   // or "discard"
```
Soft-delete only: "discard" flips a status flag, nothing is ever deleted
from S3, so a mis-swipe is always recoverable.

### 4. Download in any format/quality
```
GET /parties/{partyId}/photos/{photoId}/download?format=jpeg&quality=web
GET /parties/{partyId}/photos/{photoId}/download?format=original&quality=original   (default)
GET /parties/{partyId}/photos/{photoId}/download?pair=true                           (Live Photo zip)
-> {"downloadUrl": "https://...", "cached": true|false}
```

## The Live Photo reality (read before your demo)

- A Live Photo is a *paired* still (HEIC/JPEG) + video (MOV) sharing a
  matching Apple content-identifier UUID embedded in both files' metadata.
- A plain web `<input type="file">` picker on iOS **flattens this** --
  Safari/Chrome/Firefox on iOS hand your page a static image only, even
  when the user picked a Live Photo from their library. This is an OS
  sandboxing decision, not something fixable in your JS.
- **What does work:** if the guest uses the Photos app's Share Sheet ->
  "Save to Files" (or AirDrops it) instead of the file picker, iOS exports
  the real HEIC+MOV pair with the pairing metadata intact. Uploading both
  of those files to this API (with a shared `assetId`) gets you a genuine,
  reconstructable Live Photo pair. iCloud.com's own "download Live Photo"
  feature works the same way.
- **On download**, `pair=true` hands back a zip of the untouched original
  pair. Automatically re-animating that as a Live Photo back in the guest's
  Camera Roll isn't achievable from a web app (there's no public web API
  for writing into PhotoKit) -- frame it in your demo as "download the
  pair," not "it reanimates itself," and that's an honest, still-impressive
  feature.
- If you want guaranteed native-grade Live Photo capture (not relying on
  guests knowing the Share Sheet trick), that needs a thin native wrapper
  (e.g. Capacitor) around `PHPickerViewController`, which hands a real
  `PHLivePhoto` to app code. Worth a "future work" slide, not this weekend.

## Local testing without deploying

Each function's `app.py` only imports `common` (the layer) plus stdlib/
boto3/Pillow, so you can unit-test the pure logic (dhash, hamming_distance,
sniff_format, sharpness_score) directly:

```bash
cd layers/common/python
python3 -c "import common; print(common.hamming_distance('a1', 'a3'))"
```

Testing the Lambda handlers end-to-end still needs a deploy (or `sam local
invoke`), since they talk to real S3/DynamoDB.

## Event photo retention and regional URLs

New parties created with this version store an absolute photo deadline ten
days after the scheduled event instant. Send an ISO 8601 date with a timezone
(the web app sends UTC). Older clients without an offset are treated as UTC.
The host can reschedule until expiry. Editing a legacy party does not add a
deadline. RSVP and party records survive photo expiry.

The API caps signed URL lifetimes at the current deadline and refuses new
uploads, downloads and swipe writes once closed. Links issued before a change
to an earlier event time may survive until their original short expiry.
An hourly cleanup function checks a sparse ExpiringAlbums index, then verifies
the current party deadline with a consistent read before deleting originals,
previews, derivatives, Live Photo ZIPs and photo metadata. Cleanup waits at
least 15 minutes after closure for in-flight work. Partial failures remain
indexed for retry. Legacy collages are excluded. The index, scheduled
invocations and storage requests incur normal AWS usage charges.

The signing layer uses the regional S3 endpoint for both PUT and GET. Rebuild
the SAM package and deploy the new common layer and function references
together. Previously issued upload links cannot be repaired by changing the
hostname in JavaScript. Select the original failed photos again after updating
the backend. Do not reuse a stale .aws-sam/build directory.

Run `python3.12 -m unittest discover -s tests -v` with boto3 and Pillow
installed for offline signing, host, expiry and cleanup checks.
