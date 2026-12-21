import { test } from "node:test";
import assert from "node:assert/strict";
import { mergePreviews } from "../src/lib/galleryRefresh.js";

test("polling keeps the mounted image while metadata updates and refreshes credentials before expiry", () => {
  const group = (query, status = "READY") => [
    { photos: [{ photoId: "abc", previewUrl: "https://example.com/preview.jpg?" + query, status }] },
  ];
  const start = mergePreviews([], group("first"), 0);
  const next = mergePreviews(start, group("second", "KEPT"), 5000);
  assert.equal(next[0].photos[0].previewUrl, start[0].photos[0].previewUrl);
  assert.equal(next[0].photos[0].status, "KEPT");
  const fresh = mergePreviews(next, group("fresh"), 180000);
  assert.equal(fresh[0].photos[0].previewUrl, group("fresh")[0].photos[0].previewUrl);
  const updated = [{ photos: [{ photoId: "abc", previewUrl: "https://cdn.example.com/new.jpg" }] }];
  assert.equal(mergePreviews(next, updated, 10000)[0].photos[0].previewUrl, updated[0].photos[0].previewUrl);
  assert.deepEqual(mergePreviews(next, [], 10001), []);
});
