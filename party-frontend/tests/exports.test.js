import assert from "node:assert/strict";
import test from "node:test";
import { serverZipSelection } from "../src/lib/exports.js";

const still = { photoId: "still" };
const live = { photoId: "live", isLivePhoto: true };

test("real batch ZIPs send IDs and options without fetching media", () => {
  assert.deepEqual(serverZipSelection([live, still], "high", "still"), {
    photoIds: ["live", "still"],
    quality: "high",
    mode: "still",
  });
  assert.deepEqual(serverZipSelection([live], "original", "pair"), {
    photoIds: ["live"],
    quality: "original",
    mode: "pair",
  });
  assert.ok(serverZipSelection([live, still], "original", "video"));
});

test("individual downloads, demo media and motion conversion retain their local paths", () => {
  for (const [photos, mode] of [
    [[still], "still"],
    [[live], "still"],
    [[live], "video"],
    [[live, still], "motion"],
    [[{ ...live, local: true }, still], "pair"],
    [[], "still"],
  ])
    assert.equal(serverZipSelection(photos, "original", mode), null);
});
