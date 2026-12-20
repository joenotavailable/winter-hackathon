import assert from "node:assert/strict";
import test from "node:test";
import { statSync } from "node:fs";
import { festivals } from "../src/templates/festivals.js";
import { festivalAssets } from "../src/templates/festivalArt.js";
import { stickers } from "../src/templates/stickers.js";
import { demoClusters } from "../src/lib/demo.js";

test("festival templates have unique themes and complete artwork", () => {
  const assets = { ...stickers, ...festivalAssets };
  assert.equal(new Set(festivals.map((theme) => theme.id)).size, festivals.length);
  for (const theme of festivals) {
    assert.equal(assets[theme.hero], theme.artwork);
    for (const [name] of theme.decor) assert.ok(assets[name], name);
  }
});

test("the demo uses distinct local photos and includes multiple similar sets", () => {
  const photos = demoClusters.flatMap((cluster) => cluster.photos);
  assert.equal(new Set(photos.map((p) => p.photoId)).size, 28);
  assert.ok(demoClusters.filter((c) => c.photos.length > 1).length > 1);
  for (const photo of photos) {
    assert.equal(photo.local, true);
    assert.ok(statSync(new URL("../public" + photo.previewUrl, import.meta.url)).size > 0);
  }
});
