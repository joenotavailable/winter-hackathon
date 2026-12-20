import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarDays, eventInstant, dayKey } from "../src/lib/calendar.js";
import { festivals } from "../src/templates/festivals.js";
import { hostedPartyIds, receivedPartyIds, rememberInvite } from "../src/lib/identity.js";
import { uploadBatch, uploadError } from "../src/lib/uploads.js";

test("the five featured templates have a fixed order", () => {
  assert.deepEqual(
    festivals.slice(0, 5).map((t) => t.name),
    ["Christmas", "New Year", "Makar Sankranti", "Potluck", "Dinner Party"],
  );
});

test("calendar handles the year boundary, leap days and date-time round trips", () => {
  assert.equal(calendarDays(new Date(2026, 11, 15))[0].getDay(), 0);
  assert.ok(
    calendarDays(new Date(2026, 11, 15))
      .map(dayKey)
      .includes("2027-01-01"),
  );
  assert.ok(
    calendarDays(new Date(2028, 1, 1))
      .map(dayKey)
      .includes("2028-02-29"),
  );
  assert.throws(() => eventInstant("2026-02-29", "12:30"));
  const time = new Date(eventInstant("2027-01-14", "20:45"));
  assert.equal(dayKey(time), "2027-01-14");
  assert.equal(time.getHours(), 20);
  assert.equal(time.getMinutes(), 45);
});

test("received invitations include previously opened and RSVP'd events but never hosted events", () => {
  const storage = {
    party_host_secret_host: "placeholder",
    rsvp_replied: "{}",
    rsvp_host: "{}",
    picks_inAlbum: "[]",
  };
  Object.defineProperties(storage, {
    getItem: { value: (key) => storage[key] || null },
    setItem: { value: (key, value) => (storage[key] = value) },
  });
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  try {
    rememberInvite("guest");
    rememberInvite("guest");
    rememberInvite("host");
    assert.deepEqual(receivedPartyIds().sort(), ["guest", "inAlbum", "replied"]);
    assert.deepEqual(hostedPartyIds(), ["host"]);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});

test("upload batches use three workers and keep only failed shots for retry", async () => {
  const jobs = Array.from({ length: 10 }, (_, i) => i);
  let active = 0,
    peak = 0;
  const finished = [];
  const failures = await uploadBatch(
    jobs,
    async (i) => {
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 4));
      active--;
      if (i === 5) throw new Error("S3 rejected file");
    },
    (done) => finished.push(done),
  );
  assert.equal(peak, 3);
  assert.deepEqual(
    finished,
    jobs.map((i) => i + 1),
  );
  assert.deepEqual(failures, [{ job: 5, message: "S3 rejected file" }]);
});

test("S3 status and error code are displayed without signed request data", () => {
  assert.equal(
    uploadError(
      400,
      "<Error><Code>AuthorizationHeaderMalformed</Code><Message>private data</Message></Error>",
    ),
    "S3 upload failed (HTTP 400 · AuthorizationHeaderMalformed).",
  );
  assert.equal(uploadError(503, ""), "S3 upload failed (HTTP 503).");
});
