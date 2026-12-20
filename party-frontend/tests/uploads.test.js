import assert from "node:assert/strict";
import test from "node:test";
import { planUploads } from "../src/lib/uploads.js";

const files = (...names) => names.map((name) => ({ name }));

test("pairs original siblings independently, regardless of selection order and case", () => {
  const input = files("one.HEIC", "two.mov", "ONE.MOV", "two.Jpg", "three.png");
  const [first, second, still] = planUploads(input);
  for (const [movie, image] of [first, second]) {
    assert.equal(movie.livePhotoRole, "video");
    assert.equal(image.livePhotoRole, "image");
    assert.ok(movie.assetId);
    assert.equal(movie.assetId, image.assetId);
  }
  assert.notEqual(first[0].assetId, second[0].assetId);
  assert.equal(first[0].file, input[2]);
  assert.equal(first[1].file, input[0]);
  assert.deepEqual(still, [{ file: input[4] }]);
});

test("never labels a still as a Live Photo without its video", () => {
  const input = files("one.HEIC", "one.jpg");
  assert.deepEqual(
    planUploads(input),
    input.map((file) => [{ file }]),
  );
});

test("rejects missing or ambiguous Live Photo partners before uploading", () => {
  for (const input of [
    files("one.mov"),
    files("one.mov", "two.jpg"),
    files("one.mov", "one.jpg", "one.heic"),
  ]) {
    assert.throws(() => planUploads(input), /matching HEIC/);
  }
});
