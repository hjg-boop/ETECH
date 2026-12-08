const crypto = require("crypto");

const LIVE_WINDOW_MS = 2 * 60 * 1000; // a position older than this is shown as "last seen", not "live"
const TRIP_TIMEOUT_MS = 10 * 60 * 1000; // no pings for this long = trip considered ended

const hashKey = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");
const newKey = () => crypto.randomBytes(24).toString("hex"); // 192-bit secret, shown to the admin once

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
// Returns a clean location object, or null if the coordinates are not plausible.
const validLocation = (b = {}) => {
  const lat = num(b.lat), lng = num(b.lng);
  if (lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 && lng === 0) return null; // the classic "no GPS fix" value
  const opt = (v, min, max) => (num(v) !== null && v >= min && v <= max ? v : undefined);
  return { lat, lng, speed: opt(b.speed, 0, 100), heading: opt(b.heading, 0, 360), accuracy: opt(b.accuracy, 0, 100000) };
};

const isLive = (bus, now = Date.now()) =>
  Boolean(bus.tripActive && bus.lastLocation?.at && now - new Date(bus.lastLocation.at).getTime() <= LIVE_WINDOW_MS);

// What a student/admin is told about a bus right now.
const publicStatus = (bus, now = Date.now()) => ({
  live: isLive(bus, now),
  tripActive: Boolean(bus.tripActive),
  location: bus.lastLocation?.at ? { lat: bus.lastLocation.lat, lng: bus.lastLocation.lng, speed: bus.lastLocation.speed ?? null, at: bus.lastLocation.at } : null,
});

// Never trust req.body wholesale (it could try to set trackKeyHash / tripActive / lastLocation).
const BUS_FIELDS = ["busNumber", "routeName", "driverName", "driverPhone", "stops", "capacity", "active"];
const pickBusFields = (body = {}) => {
  const out = {};
  BUS_FIELDS.forEach((k) => { if (body[k] !== undefined) out[k] = body[k]; });
  if (Array.isArray(out.stops)) out.stops = out.stops.slice(0, 60).map((s) => ({ name: String(s?.name || "").slice(0, 100), time: String(s?.time || "").slice(0, 20) })).filter((s) => s.name);
  return out;
};

module.exports = { LIVE_WINDOW_MS, TRIP_TIMEOUT_MS, hashKey, newKey, validLocation, isLive, publicStatus, pickBusFields };
