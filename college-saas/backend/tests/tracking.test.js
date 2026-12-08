const test = require("node:test");
const assert = require("node:assert/strict");
const { hashKey, newKey, validLocation, isLive, publicStatus, pickBusFields, LIVE_WINDOW_MS } = require("../utils/tracking");

test("driver keys are long, random, and only their hash is comparable", () => {
  const a = newKey(), b = newKey();
  assert.equal(a.length, 48);
  assert.notEqual(a, b);
  assert.equal(hashKey(a), hashKey(a));
  assert.notEqual(hashKey(a), hashKey(b));
  assert.ok(!hashKey(a).includes(a));
});

test("locations: plausible coordinates only", () => {
  assert.deepEqual(validLocation({ lat: 14.05, lng: 78.75, speed: 8.2, accuracy: 12 }), { lat: 14.05, lng: 78.75, speed: 8.2, heading: undefined, accuracy: 12 });
  [{}, { lat: "14", lng: "78" }, { lat: 91, lng: 0 }, { lat: 0, lng: 181 }, { lat: 0, lng: 0 }, { lat: NaN, lng: 5 }, { lat: Infinity, lng: 5 }, null].forEach((bad) =>
    assert.equal(validLocation(bad ?? undefined), null, JSON.stringify(bad))
  );
  assert.equal(validLocation({ lat: 10, lng: 10, speed: -5 }).speed, undefined, "absurd speed dropped, location kept");
});

test("a bus is 'live' only during a trip with a recent position", () => {
  const now = Date.now();
  const at = (ms) => new Date(now - ms);
  assert.equal(isLive({ tripActive: true, lastLocation: { at: at(10_000) } }, now), true);
  assert.equal(isLive({ tripActive: true, lastLocation: { at: at(LIVE_WINDOW_MS + 1000) } }, now), false, "stale");
  assert.equal(isLive({ tripActive: false, lastLocation: { at: at(1000) } }, now), false, "trip ended");
  assert.equal(isLive({ tripActive: true }, now), false, "no position yet");
});

test("what students are told never includes the secret hash or driver internals", () => {
  const s = publicStatus({ tripActive: true, trackKeyHash: "SECRET", lastLocation: { lat: 1, lng: 2, speed: 3, accuracy: 9, at: new Date() } });
  assert.deepEqual(Object.keys(s).sort(), ["live", "location", "tripActive"]);
  assert.ok(!JSON.stringify(s).includes("SECRET"));
  assert.deepEqual(Object.keys(s.location).sort(), ["at", "lat", "lng", "speed"]);
});

test("bus create/update only accepts whitelisted fields", () => {
  const out = pickBusFields({ busNumber: "AP-39", routeName: "Town", trackKeyHash: "x", tripActive: true, lastLocation: { lat: 1 }, tenant: "other", stops: [{ name: "A", time: "8" }, { name: "" }, { time: "no name" }] });
  assert.deepEqual(Object.keys(out).sort(), ["busNumber", "routeName", "stops"]);
  assert.deepEqual(out.stops, [{ name: "A", time: "8" }]);
});
