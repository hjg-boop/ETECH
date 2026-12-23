const asyncHandler = require("express-async-handler");
const { PLANS } = require("../../../config/plans");
const rzp = require("../../../utils/razorpay");
const { tenantUrl } = require("../../../utils/tenantUrl");
const { findPostgresTenant } = require("../../../services/db/tenantDirectory");
const database = () => require("../../../services/db/prisma");

async function updatePostgresSubscription(client, tenant, patch) {
  return client.tenant.updateMany({
    where: { id: tenant.id, razorpaySubscriptionId: tenant.razorpaySubscriptionId, status: { not: "suspended" } },
    data: patch
  });
}

// @desc  Start a subscription. Returns Razorpay's hosted checkout link.
// @route POST /api/billing/checkout   (admin)
const checkout = asyncHandler(async (req, res) => {
  const plan = req.body?.plan;
  if (!["starter", "growth"].includes(plan)) {res.status(400);throw new Error("Choose the Starter or Growth plan. For Enterprise, contact sales.");}
  const planId = process.env[`RAZORPAY_PLAN_${plan.toUpperCase()}`];
  if (!rzp.configured() || !planId) {res.status(503);throw new Error("Online billing is not configured yet. Please contact support.");}

  const sub = await rzp.call("POST", "/subscriptions", {
    plan_id: planId,
    total_count: 120, // monthly cycles; the customer can cancel any time
    customer_notify: 1,
    notes: { tenantId: String(req.tenant._id), plan } // echoed back on every webhook
  });

  const saved = await database().tenant.updateMany({
    where: { id: String(req.tenant._id), razorpaySubscriptionId: req.tenant.razorpaySubscriptionId, status: { not: "suspended" } },
    data: { razorpaySubscriptionId: sub.id }
  });
  if (!saved.count) {res.status(409);throw new Error("College subscription changed. Reload billing and try again.");}

  res.json({ success: true, message: "Checkout created", data: { checkoutUrl: sub.short_url, returnTo: tenantUrl(req.tenant, "/admin/billing") } });
});

// @desc  Cancel at the end of the paid period (access continues until then).
// @route POST /api/billing/cancel   (admin)
const cancel = asyncHandler(async (req, res) => {
  const id = req.tenant.razorpaySubscriptionId;
  if (!id) {res.status(400);throw new Error("There is no active subscription to cancel.");}
  if (!rzp.configured()) {res.status(503);throw new Error("Online billing is not configured yet.");}
  await rzp.call("POST", `/subscriptions/${id}/cancel`, { cancel_at_cycle_end: 1 });
  res.json({ success: true, message: "Your subscription will end at the close of the current billing period.", data: {} });
});

// Pure mapping of a provider event to the Tenant fields it should change.
const applyEvent = (type, entity, tenant) => {
  const patch = {};
  switch (type) {
    case "subscription.activated":
    case "subscription.charged":
    case "subscription.resumed":{
        const plan = entity.notes?.plan;
        if (Object.hasOwn(PLANS, plan)) patch.plan = plan;
        patch.status = "active";
        patch.pastDueSince = null;
        patch.razorpaySubscriptionId = entity.id;
        if (entity.current_end) patch.currentPeriodEnd = new Date(entity.current_end * 1000);
        break;
      }
    case "subscription.pending": // a renewal charge failed and is being retried
    case "subscription.halted": //  retries exhausted
      patch.status = "past_due";
      if (!tenant.pastDueSince) patch.pastDueSince = new Date();
      break;
    case "subscription.cancelled":
    case "subscription.completed":
      patch.status = "canceled"; // keeps access until currentPeriodEnd
      break;
    default:
      return null; // events we don't act on
  }
  return patch;
};

// Razorpay subscription status -> the same event names the webhook uses, so one code path handles both.
const EVENT_FOR_STATUS = {
  active: "subscription.activated",
  pending: "subscription.pending",
  halted: "subscription.halted",
  cancelled: "subscription.cancelled",
  completed: "subscription.completed",
  expired: "subscription.completed"
};

// @desc  Ask Razorpay directly "is this college's subscription paid?" and apply the answer. Used right after
//        checkout (and as a safety net if the webhook is late or misconfigured). Razorpay is the source of truth,
//        so nothing the browser sends can activate a plan.
// @route POST /api/billing/sync   (admin)
const sync = asyncHandler(async (req, res) => {
  const tenant = await findPostgresTenant({ id: String(req.tenant._id) });
  if (!tenant?.razorpaySubscriptionId) return res.json({ success: true, message: "No subscription yet", data: { changed: false } });
  if (!rzp.configured()) {res.status(503);throw new Error("Online billing is not configured yet.");}

  const entity = await rzp.call("GET", `/subscriptions/${tenant.razorpaySubscriptionId}`);
  // Only trust a subscription that WE created for THIS college.
  if (entity.notes?.tenantId && String(entity.notes.tenantId) !== String(tenant._id)) {res.status(409);throw new Error("Subscription does not belong to this college");}
  const type = EVENT_FOR_STATUS[entity.status];
  const patch = type ? applyEvent(type, entity, tenant) : null;
  let changed = Boolean(patch);
  if (patch) {
    changed = (await updatePostgresSubscription(database(), tenant, patch)).count === 1;
    if (changed) Object.assign(tenant, patch);
  }
  res.json({ success: true, message: "Billing status checked", data: { changed, status: tenant.status, plan: tenant.plan } });
});

// @desc  Razorpay webhook. Public, authenticated ONLY by the HMAC signature.
// @route POST /api/billing/webhook
const webhook = asyncHandler(async (req, res) => {
  const ok = rzp.verifyWebhookSignature(req.rawBody, req.get("x-razorpay-signature"), process.env.RAZORPAY_WEBHOOK_SECRET);
  if (!ok) return res.status(400).json({ success: false, message: "Invalid signature" });

  const { event, payload } = req.body || {};
  const entity = payload?.subscription?.entity;
  const eventId = require("crypto").createHash("sha256").update(req.rawBody).digest("hex");
  if (!entity || !event) return res.json({ success: true, message: "Ignored" });

  if (typeof entity.id !== "string" || !entity.id) return res.json({ success: true, message: "Ignored" });
  const result = await database().$transaction(async (tx) => {
    const tenant = await tx.tenant.findUnique({ where: { razorpaySubscriptionId: entity.id } });
    if (!tenant || entity.notes?.tenantId && String(entity.notes.tenantId) !== tenant.id) return "Unknown tenant";
    const patch = applyEvent(event, entity, tenant);
    if (!patch) return "Ignored";
    if (eventId) {
      const inserted = await tx.billingEvent.createMany({ data: { eventId, tenantId: tenant.id, type: event }, skipDuplicates: true });
      if (!inserted.count) return "Duplicate";
    }
    const updated = await updatePostgresSubscription(tx, tenant, patch);
    return updated.count ? "OK" : "Ignored";
  });
  return res.json({ success: true, message: result });

});

module.exports = { checkout, cancel, sync, webhook, applyEvent, EVENT_FOR_STATUS };
