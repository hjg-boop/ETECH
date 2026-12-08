const test = require("node:test");
const assert = require("node:assert/strict");
const { joinWindows } = require("../utils/joinWindows");

test("join windows are rolling 7 and 30 days", () => {
  const now = new Date("2026-11-18T12:00:00Z");
  const w = joinWindows(now);
  assert.equal(w.week.toISOString(), "2026-11-11T12:00:00.000Z");
  assert.equal(w.month.toISOString(), "2026-10-19T12:00:00.000Z");
});
