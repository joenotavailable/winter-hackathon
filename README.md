# Confetti — Party Invites, RSVPs & Photo Dump

A serverless party platform for creating custom invites, collecting RSVPs without guest sign-up, and sharing/curating party photo dumps (with burst clustering, swipe-to-pick, Live Photo pair support, and collages).

**Live Preview:** https://preview-2vww--party-frontend.amplify.app

## Features

- **Party Invites & Design Studio:** Quick party creator with 28 themes plus a Fabric.js canvas studio for stickers, shapes, and freehand drawing.
- **No-Signup Guest RSVPs:** Shareable party links (`/p/{partyId}`) with idempotent guest RSVPs and host-only management.
- **Photo Dump & Burst Curation:** Direct-to-S3 presigned uploads, exact (SHA-256) and near-duplicate (dHash) clustering, sharpness ordering, and Tinder-style swipe keep/discard.
- **On-Demand Downloads & Live Photos:** Format/quality transforms cached in S3, batch ZIP export, and paired HEIC + MOV Live Photo support (with an optional iOS share-extension helper).

## Screenshots

### Create a Party & Live Preview
![Create a Party](docs/screenshots/create-party.png)

### Photo Dump Gallery
![Photo Dump Gallery](docs/screenshots/photo-dump.png)

## Project Structure

- [`party-frontend/`](party-frontend/README.md) — React + Vite web app (hosted on AWS Amplify Gen 3).
- [`image-dump-service/`](image-dump-service/README.md) — AWS SAM serverless backend (API Gateway, Lambda, DynamoDB, S3, SQS, Step Functions).
- [`party-ios/`](party-ios/README.md) — Optional iOS host app & share extension for saving Live Photo pairs to Photos.
