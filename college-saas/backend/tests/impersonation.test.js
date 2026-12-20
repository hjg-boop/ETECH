const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const { impersonationBlocked } = require("../utils/impersonation");
process.env.JWT_SECRET = "s";
const generateToken = require("../utils/generateToken");

test("support mode: reading and content fixes are allowed; takeover, money, SMS and data export are not", () => {
  const blocked = [["PUT", "/api/auth/change-password"], ["POST", "/api/users"], ["PUT", "/api/users/123/reset"], ["POST", "/api/billing/checkout"], ["POST", "/api/messaging/test"],
    ["POST", "/api/parents/generate"], ["GET", "/api/tenants/export"], ["POST", "/api/tenants/export"]];
  const allowed = [["GET", "/api/users"], ["GET", "/api/billing/x"], ["GET", "/api/students"], ["PUT", "/api/settings/site"], ["POST", "/api/students"], ["PATCH", "/api/enquiries/1"]];
  blocked.forEach(([m, p]) => assert.equal(impersonationBlocked(m, p), true, `${m} ${p}`));
  allowed.forEach(([m, p]) => assert.equal(impersonationBlocked(m, p), false, `${m} ${p}`));
});

test("support-mode token: short-lived, tenant-bound, carries who is behind it", () => {
  const t = generateToken("u1", "admin", "t1", { imp: "owner@platform.in", expiresIn: "30m", version: 0 });
  const d = jwt.verify(t, "s");
  assert.equal(d.tid, "t1");
  assert.equal(d.imp, "owner@platform.in");
  assert.ok(d.exp - d.iat <= 30 * 60);
  const normal = jwt.verify(generateToken("u1", "admin", "t1", {version:0}), "s");
  assert.equal(normal.imp, undefined);
  assert.throws(() => generateToken("u1", "admin", null), /tenantId/);
});
