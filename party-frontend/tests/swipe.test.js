import test from "node:test";
import assert from "node:assert/strict";
import { dragDistance, swipeThreshold, wheelGesture } from "../src/lib/swipe.js";

test("swipes follow the mean horizontal travel of one or two contacts", () => {
  assert.equal(dragDistance([{ dx: 90, dy: 3 }]), 90);
  assert.equal(
    dragDistance([
      { dx: -120, dy: 4 },
      { dx: -110, dy: 2 },
    ]),
    -115,
  );
  assert.equal(
    dragDistance([
      { dx: 130, dy: 2 },
      { dx: 120, dy: -3 },
    ]),
    125,
  );
  assert.ok(swipeThreshold(320) < swipeThreshold(600));
});
test("reject pinches, vertical scroll, resting fingers and three contacts", () => {
  const a = { dx: 100, dy: 0 };
  assert.equal(dragDistance([a, { dx: -80, dy: 0 }]), 0);
  assert.equal(dragDistance([a, { dx: 0, dy: 0 }]), 0);
  assert.equal(dragDistance([{ dx: 90, dy: 125 }, a]), 0);
  assert.equal(dragDistance([a, a, a]), 0);
});
test("one trackpad flick including inertia commits just once", () => {
  const scroll = wheelGesture();
  const events = [-32, -30, -34, -35, -25, -16, -11, -6, -1].map((deltaX) =>
    scroll({ deltaX, deltaY: 1 }, 450),
  );
  assert.deepEqual(
    events.filter((e) => e?.commit),
    [{ offset: 96, commit: true }],
  );
  assert.deepEqual(wheelGesture()({ deltaX: 6, deltaY: 0, deltaMode: 1 }, 450), {
    offset: -96,
    commit: true,
  });
});
test("vertical scroll and pinch zoom cannot pick photos", () => {
  const scroll = wheelGesture();
  assert.equal(scroll({ deltaX: 12, deltaY: 112 }, 450), null);
  assert.equal(scroll({ deltaX: 150, deltaY: 0 }, 450), null);
  assert.equal(wheelGesture()({ deltaX: 80, deltaY: 1, ctrlKey: true }, 450), null);
});

function flicks(samples) {
  const scroll = wheelGesture();
  return samples.flatMap(([timeStamp, deltaX]) => {
    const result = scroll({ timeStamp, deltaX, deltaY: 0 }, 450);
    return result?.commit ? [Math.sign(result.offset)] : [];
  });
}

test("successive same-direction swipes break through a continuous momentum tail", () => {
  const samples = [
    -18, -30, -38, -52, -34, -18, -8, -3, -1, -2, -6, -12, -26, -41, -34, -20, -10, -8, -3, -16, -32, -46,
  ];
  assert.deepEqual(flicks(samples.map((dx, i) => [i * 12, dx])), [1, 1, 1]);
});
test("reversing direction does not require a pause", () => {
  assert.deepEqual(
    flicks([
      [0, -87],
      [12, -39],
      [24, 19],
      [36, 60],
      [48, -83],
    ]),
    [1, -1, 1],
  );
});
test("distinct quick flicks register even with less than 190 ms of quiet", () => {
  assert.deepEqual(
    flicks([
      [0, 90],
      [110, 95],
      [235, 90],
    ]),
    [-1, -1, -1],
  );
});
test("a rising flick and long jittery momentum tail register only once", () => {
  const samples = [
    20,
    30,
    42,
    62,
    87,
    0,
    70,
    52,
    41,
    36,
    38,
    31,
    29,
    28,
    18,
    19,
    13,
    8,
    6,
    4,
    2,
    ...Array(180).fill(1),
  ];
  assert.deepEqual(flicks(samples.map((dx, i) => [i * 10, dx])), [-1]);
});
