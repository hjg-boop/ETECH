const test = require("node:test");
const assert = require("node:assert/strict");
const { hashToken, issueVerificationToken, requireVerifiedEmail, VERIFY_HOURS } = require("../utils/emailVerification");

test("verification tokens: random, only the hash is stored, expiry set", () => {
  const u1 = {}; const u2 = {};
  const t1 = issueVerificationToken(u1);
  const t2 = issueVerificationToken(u2);
  assert.equal(t1.length, 64);
  assert.notEqual(t1, t2);
  assert.equal(u1.verifyTokenHash, hashToken(t1));
  assert.ok(!JSON.stringify(u1).includes(t1), "raw token is not kept on the user");
  const hours = (u1.verifyTokenExpires - Date.now()) / 3600000;
  assert.ok(hours > VERIFY_HOURS - 0.1 && hours <= VERIFY_HOURS);
});

test("requireVerifiedEmail: blocks only accounts explicitly marked unverified", () => {
  const run = (user) => { let out = "next"; const res = { status(c) { out = c; return this; }, json(b) { out = [out, b.code]; return this; } }; requireVerifiedEmail({ user }, res, () => { out = "next"; }); return out; };
  assert.equal(run({ emailVerified: true }), "next");
  assert.equal(run({}), "next", "older accounts without the field are treated as verified");
  assert.deepEqual(run({ emailVerified: false }), [403, "EMAIL_NOT_VERIFIED"]);
});
