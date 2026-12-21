# Confetti — Party Invites, RSVPs & Photo Dump

A serverless party platform for creating custom invites, collecting RSVPs without guest sign-up, and sharing/curating party photo dumps (with burst clustering, swipe-to-pick, Live Photo pair support, and collages).

**Live App:** https://confetti.amplify.app

## Features

- **Party Invites & Design Studio:** Quick party creator with 28 themes plus a Fabric.js canvas studio for stickers, shapes, and freehand drawing.
- **No-Signup Guest RSVPs:** Shareable party links (`/p/{partyId}`) with idempotent guest RSVPs and host-only management.
- **Photo Dump & Burst Curation:** Direct-to-S3 presigned uploads, exact (SHA-256) and near-duplicate (dHash) clustering, sharpness ordering, and Tinder-style swipe keep/discard.
- **On-Demand Downloads & Live Photos:** Format/quality transforms cached in S3, background batch ZIP exports with progress and direct downloads, and paired HEIC + MOV Live Photo support (with an optional iOS share-extension helper).

## AWS architecture

![Animated Confetti request and processing flows](docs/architecture/confetti.gif)

[Scalable animated SVG](docs/architecture/confetti.svg) · [Official AWS architecture icons](https://aws.amazon.com/architecture/icons/)

The diagram shows the architecture defined in this repository. CloudFront serves signed previews and resized downloads when `EnableCloudFront=true` is enabled on the SAM stack.

- **AWS Amplify Hosting** serves the web app.
- **API Gateway** receives requests from the app.
- **Lambda** runs the app’s backend actions: parties, RSVPs, photos, and collages.
- **DynamoDB** stores party details, RSVPs, and photo records.
- **S3** stores uploaded photos, videos, and generated files.
- **CloudFront** delivers cached photo previews and resized images.
- **KMS** signs access to those private images.
- **SQS** queues uploaded photos for processing.
- **Step Functions** coordinates photo processing.
- **EventBridge** runs the hourly photo cleanup.

## Screenshots

### Create a Party & Live Preview
![Create a Party](docs/screenshots/create-party.png)

### Design Studio
![Design Studio](docs/screenshots/design-studio.png)

### Photo Dump Gallery
![Photo Dump Gallery](docs/screenshots/photo-dump.png)

## Project Structure

- [`party-frontend/`](party-frontend/README.md) — React + Vite web app (hosted on AWS Amplify Gen 3).
- [`image-dump-service/`](image-dump-service/README.md) — AWS SAM serverless backend (API Gateway, Lambda, DynamoDB, S3, SQS, Step Functions).
- [`party-ios/`](party-ios/README.md) — Optional iOS host app & share extension for saving Live Photo pairs to Photos.
