const test = require("node:test");
const assert = require("node:assert/strict");
const { postgresSources } = require("../modules/data/services/tenantExport");
const { bucketWeeks, lastMonths, weekStart } = require("../utils/insights");

test("tenant export includes business records and excludes platform accounts and audit", () => {
  const names = postgresSources("unused");
  for (const name of ["User", "Student", "Faculty", "Payment", "StudentFeeAccount", "MidResult",
    "AdmissionEnquiry", "Bus", "CollegeSettings", "Assignment", "Document", "ParentChild"]) {
    assert.ok(names.has(name), name);
  }
  for (const name of ["Tenant", "PlatformAdmin", "PlatformAudit"]) assert.ok(!names.has(name), name);
});

test("weekly buckets: zero-filled, oldest first, Monday weeks", () => {
  const now = new Date("2026-11-18T10:00:00Z"); // a Wednesday
  assert.equal(weekStart(now).toISOString().slice(0, 10), "2026-11-16");
  const b = bucketWeeks(["2026-11-17T01:00:00Z", "2026-11-16T00:00:00Z", "2026-11-10T12:00:00Z", "2025-01-01T00:00:00Z"], now, 4);
  assert.deepEqual(b.map((x) => x.weekStart), ["2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16"]);
  assert.deepEqual(b.map((x) => x.count), [0, 0, 1, 2], "old dates are ignored");
});

test("last months, crossing a year boundary", () => {
  assert.deepEqual(lastMonths(new Date("2026-02-10T00:00:00Z"), 4), ["2025-11", "2025-12", "2026-01", "2026-02"]);
  assert.equal(lastMonths(new Date("2026-11-18T00:00:00Z"), 6).length, 6);
});
