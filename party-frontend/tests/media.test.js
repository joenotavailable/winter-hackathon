import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  canSharePhotoBatch,
  saveFlow,
  batchProblem,
  sharePhotoBatch,
  bundle,
  mediaFile,
  motionJpeg,
  readLiveParts,
} from "../src/lib/media.js";
import { motionVideo } from "../src/lib/motionVideo.js";
import { Input, BlobSource, MP4 } from "mediabunny";

const original = (name) => readFileSync(new URL("../public/demo/" + name, import.meta.url));
const jpeg = mediaFile(original("disco.jpg"), "IMG_0908.JPG");
const mov = mediaFile(original("disco.mov"), "IMG_0908.MOV");

test("original pairs unpack as two correctly typed files, preserving all bytes", async () => {
  const zip = await bundle([mov, jpeg]);
  const { still, video } = await readLiveParts(zip);
  assert.equal(still.type, "image/jpeg");
  assert.equal(video.type, "video/quicktime");
  assert.deepEqual(Buffer.from(await still.arrayBuffer()), original("disco.jpg"));
  assert.deepEqual(Buffer.from(await video.arrayBuffer()), original("disco.mov"));
  assert.equal(mediaFile(new Uint8Array(), "IMG_0001.HEIC").type, "image/heic");
});
test("incomplete pairs and invalid stills fail without a misleading export", async () => {
  await assert.rejects(readLiveParts(await bundle([jpeg])), /matching MOV/);
  await assert.rejects(
    motionJpeg(new Blob(["bad"]), new Blob(["bad"], { type: "video/mp4" })),
    /complete JPEG/,
  );
});
test("XMP directory locates a playable MP4 following the JPEG end marker", async () => {
  const video = await motionVideo(mov);
  const result = await motionJpeg(jpeg, video);
  const bytes = Buffer.from(await result.arrayBuffer());
  const header = bytes.subarray(0, 3000).toString();
  assert.match(header, /Camera:MotionPhoto="1"/);
  assert.match(header, /Item:Mime="video\/mp4"/);
  const size = Number(header.match(/Item:Length="(\d+)"/)[1]);
  assert.equal(size, video.size);
  assert.equal(bytes.readUInt16BE(bytes.length - size - 2), 0xffd9);
  assert.equal(bytes.subarray(-size + 4, -size + 8).toString(), "ftyp");
  const input = new Input({ formats: [MP4], source: new BlobSource(result.slice(-size)) });
  try {
    assert.ok(await input.getPrimaryVideoTrack());
    assert.ok(Math.abs((await input.computeDuration()) - 3) < 0.1);
  } finally {
    input.dispose();
  }
});

test("batch share hands the selected files to the browser once with no URL, title or archive", async () => {
  const calls = [];
  const files = [jpeg, mediaFile(original("disco.jpg"), "second.jpg")];
  const device = {
    canShare: (data) => data.files === files,
    share: (data) => {
      calls.push(data);
      return Promise.resolve();
    },
  };
  const result = sharePhotoBatch(files, device);
  assert.equal(calls.length, 1);
  assert.deepEqual(Object.keys(calls[0]), ["files"]);
  assert.equal(calls[0].files, files);
  await result;
});

test("batch Photos action rejects mixed media and unsupported selections without downloading", () => {
  const device = { canShare: () => true, share: () => assert.fail("unexpected share") };
  assert.equal(canSharePhotoBatch([jpeg, mov], device), false);
  assert.equal(canSharePhotoBatch([jpeg, jpeg], {}), false);
  assert.equal(canSharePhotoBatch([jpeg, jpeg], { ...device, canShare: () => false }), false);
  assert.equal(
    canSharePhotoBatch([jpeg, jpeg], {
      ...device,
      canShare: () => {
        throw new Error("unsupported");
      },
    }),
    false,
  );
  assert.throws(() => sharePhotoBatch([jpeg, mov], device), /unavailable/);
});

test("multi-select always prepares one image batch, even if the share API is missing", () => {
  const live = { isLivePhoto: true };
  assert.equal(saveFlow([{}, {}], "still"), "batch");
  assert.equal(saveFlow([{}, {}], "pair"), "batch");
  assert.equal(saveFlow([{}, live], "still"), "batch");
  assert.equal(saveFlow([{}, live], "pair"), "media");
  assert.equal(saveFlow([live], "pair"), "single");
  assert.equal(saveFlow([{}], "still"), "single");
  assert.match(batchProblem([jpeg, jpeg], {}, false), /HTTPS/);
  assert.match(batchProblem([jpeg, jpeg], {}, true), /file sharing/);
  const supported = { share() {}, canShare: ({ files }) => files.length <= 2 };
  assert.equal(batchProblem([jpeg, jpeg], supported, true), "");
  assert.match(batchProblem([jpeg, jpeg, jpeg], supported, true), /smaller/);
});
