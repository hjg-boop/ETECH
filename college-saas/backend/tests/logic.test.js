const test = require("node:test");
const assert = require("node:assert/strict");
const { accessLevel, trialDaysLeft } = require("../utils/subscription");
const { applyEvent } = require("../modules/platform/controllers/billingController");
const { verifyWebhookSignature } = require("../utils/razorpay");
const { validateSlug } = require("../utils/slug");
const { limitsFor, hasFeature } = require("../config/plans");
const { tenantUrl } = require("../utils/tenantUrl");
const crypto = require("crypto");

const day = 86400000;
const ago = (d) => new Date(Date.now() - d * day);
const ahead = (d) => new Date(Date.now() + d * day);

test("access levels", () => {
  assert.equal(accessLevel({ status: "active" }), "full");
  assert.equal(accessLevel({ status: "suspended" }), "blocked");
  assert.equal(accessLevel({ status: "trialing", trialEndsAt: ahead(3) }), "full");
  assert.equal(accessLevel({ status: "trialing", trialEndsAt: ago(1) }), "readonly");
  assert.equal(accessLevel({ status: "past_due", pastDueSince: ago(2) }), "full"); // grace period
  assert.equal(accessLevel({ status: "past_due", pastDueSince: ago(9) }), "readonly");
  assert.equal(accessLevel({ status: "canceled", currentPeriodEnd: ahead(5) }), "full"); // paid-up until period end
  assert.equal(accessLevel({ status: "canceled", currentPeriodEnd: ago(1) }), "readonly");
});

test("trial days left", () => {
  assert.equal(trialDaysLeft({ status: "trialing", trialEndsAt: ahead(3) }), 3);
  assert.equal(trialDaysLeft({ status: "trialing", trialEndsAt: ago(3) }), 0);
  assert.equal(trialDaysLeft({ status: "active" }), null);
});

test("plan limits and overrides", () => {
  assert.equal(limitsFor({ plan: "starter" }).students, 300);
  assert.equal(limitsFor({ plan: "starter", limitOverrides: { students: 500 } }).students, 500);
  assert.equal(limitsFor({ plan: "enterprise" }).students, null);
  assert.equal(hasFeature({ plan: "starter" }, "hostel"), false);
  assert.equal(hasFeature({ plan: "growth" }, "hostel"), true);
  assert.equal(hasFeature({ plan: "starter", featureOverrides: ["hostel"] }, "hostel"), true);
});

test("slug rules", () => {
  assert.equal(validateSlug("My-College").slug, "my-college");
  ["ab", "-bad", "bad-", "has space", "a".repeat(31), "x--y", "admin", "UPPER_CASE"].forEach((s) => assert.equal(validateSlug(s).ok, false, s));
  ["abc", "bits-rayachoty", "college2"].forEach((s) => assert.equal(validateSlug(s).ok, true, s));
});

test("webhook signature: constant-time, exact match only", () => {
  const body = Buffer.from('{"a":1}');
  const sig = crypto.createHmac("sha256", "k").update(body).digest("hex");
  assert.equal(verifyWebhookSignature(body, sig, "k"), true);
  assert.equal(verifyWebhookSignature(body, sig, "other"), false);
  assert.equal(verifyWebhookSignature(Buffer.from('{"a":2}'), sig, "k"), false);
  assert.equal(verifyWebhookSignature(body, "short", "k"), false);
  assert.equal(verifyWebhookSignature(undefined, sig, "k"), false);
});

test("billing events map to tenant changes", () => {
  const activated = applyEvent("subscription.activated", { id: "sub_1", notes: { plan: "starter" }, current_end: 1900000000 }, {});
  assert.equal(activated.status, "active");
  assert.equal(activated.plan, "starter");
  assert.equal(activated.pastDueSince, null);
  assert.equal(activated.currentPeriodEnd.getTime(), 1900000000 * 1000);
  assert.equal(applyEvent("subscription.activated", { id: "s", notes: { plan: "platinum" } }, {}).plan, undefined); // unknown plan ignored
  assert.equal(applyEvent("subscription.halted", {}, {}).status, "past_due");
  const keep = new Date(Date.now() - day);
  assert.equal(applyEvent("subscription.pending", {}, { pastDueSince: keep }).pastDueSince, undefined); // don't reset the grace clock
  assert.equal(applyEvent("subscription.cancelled", {}, {}).status, "canceled");
  assert.equal(applyEvent("invoice.paid", {}, {}), null);
});

test("tenant URLs", () => {
  const saved = { ...process.env };
  process.env.ROOT_DOMAIN = "campus.example"; process.env.NODE_ENV = "production";
  assert.equal(tenantUrl({ slug: "acme" }, "/login"), "https://acme.campus.example/login");
  assert.equal(tenantUrl({ slug: "acme", customDomain: "erp.acme.edu" }, "/x"), "https://erp.acme.edu/x");
  delete process.env.ROOT_DOMAIN; process.env.CLIENT_URL = "http://localhost:5173";
  assert.equal(tenantUrl({ slug: "acme" }, "/verify/abc"), "http://localhost:5173/verify/abc?tenant=acme");
  Object.assign(process.env, saved);
});

const { addMonths, daysUntil } = require("../utils/subscription");

test("paid period: active colleges go read-only after the paid-until date + grace; no end date = unmetered", () => {
  assert.equal(accessLevel({ status: "active" }), "full");
  assert.equal(accessLevel({ status: "active", currentPeriodEnd: ahead(10) }), "full");
  assert.equal(accessLevel({ status: "active", currentPeriodEnd: ago(3) }), "full", "inside the 7-day grace");
  assert.equal(accessLevel({ status: "active", currentPeriodEnd: ago(8) }), "readonly");
});

test("addMonths clamps to the end of shorter months and handles year change", () => {
  const iso = (d) => d.toISOString().slice(0, 10);
  assert.equal(iso(addMonths("2026-01-31T00:00:00Z", 1)), "2026-02-28");
  assert.equal(iso(addMonths("2028-01-31T00:00:00Z", 1)), "2028-02-29");
  assert.equal(iso(addMonths("2026-11-18T00:00:00Z", 3)), "2027-02-18");
  assert.equal(iso(addMonths("2026-11-18T00:00:00Z", 12)), "2027-11-18");
});

test("daysUntil", () => {
  assert.equal(daysUntil(ahead(5)), 5);
  assert.equal(daysUntil(null), null);
});

const { EVENT_FOR_STATUS } = require("../modules/platform/controllers/billingController");

test("Razorpay subscription statuses map onto the same tenant changes as webhooks", () => {
  const entity = { id: "sub_1", notes: { plan: "starter" }, current_end: 1900000000 };
  const paid = applyEvent(EVENT_FOR_STATUS.active, entity, {});
  assert.equal(paid.status, "active");
  assert.equal(paid.plan, "starter");
  assert.equal(applyEvent(EVENT_FOR_STATUS.halted, entity, {}).status, "past_due");
  assert.equal(applyEvent(EVENT_FOR_STATUS.expired, entity, {}).status, "canceled");
  assert.equal(EVENT_FOR_STATUS.created, undefined, "a checkout that was never paid changes nothing");
  assert.equal(EVENT_FOR_STATUS.authenticated, undefined);
});
