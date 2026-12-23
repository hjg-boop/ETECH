const express = require("express");
const crypto = require("crypto");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const router = express.Router();
const c = require("../controllers/messagingController");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { requireVerifiedEmail } = require("../../../utils/emailVerification");
const { createLimiter } = require("../../../middleware/rateLimit");

// Twilio inbound WhatsApp webhook: verify provider signature, then allow only
// senders explicitly approved by this tenant's administrator.
router.post("/whatsapp/inbound", asyncHandler(async (req, res) => {
  const tenantSlug = String(req.query.tenant || "").toLowerCase().trim();
  const tenant = tenantSlug ? await prisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { id: true, name: true } }) : null;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  if (!tenant || !authToken) return res.status(404).send("Webhook is not configured");
  const params = req.body || {};
  const url = `${req.protocol}://${req.get("host")}${req.originalUrl}`;
  let signed = url;
  for (const key of Object.keys(params).sort()) {
    const value = params[key];
    signed += key + (Array.isArray(value) ? value.join("") : String(value ?? ""));
  }
  const expected = crypto.createHmac("sha1", authToken).update(signed).digest("base64");
  const supplied = String(req.get("x-twilio-signature") || "");
  const a = Buffer.from(expected); const b = Buffer.from(supplied);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(403).send("Invalid provider signature");
  const from = String(params.From || ""); const senderDigits = from.replace(/^whatsapp:/i, "").replace(/\D/g, "");
  const body = String(params.Body || "").trim();
  if (!/^whatsapp:\+\d{8,15}$/i.test(from) || !body || body.length > 4000) return res.status(400).send("Expected a WhatsApp sender and message body");
  const settings = await prisma.collegeSettings.findUnique({ where: { tenantId: tenant.id }, select: { alerts: true } });
  const allowed = Array.isArray(settings?.alerts?.whatsappNoticeSenders) ? settings.alerts.whatsappNoticeSenders : [];
  const senderAllowed = allowed.some((value) => String(value).replace(/\D/g, "") === senderDigits);
  if (!senderAllowed) return res.status(403).send("Sender is not authorized for notices");
  const admin = await prisma.user.findFirst({ where: { tenantId: tenant.id, role: "admin", status: "active" }, select: { id: true } });
  if (!admin) return res.status(503).send("College notice owner is unavailable");
  const sid = String(params.MessageSid || "");
  const title = body.split(/\r?\n/, 1)[0].slice(0, 160) || "WhatsApp notice";
  const description = `${body}${sid ? `\n\n[WhatsApp message ${sid}]` : ""}`;
  await prisma.notice.create({ data: { id: newId(), tenantId: tenant.id, title, description, targetScope: "college", priority: "normal", createdById: admin.id } });
  res.type("text/xml").send("<Response></Response>");
}));

// Public Twilio delivery callback. The handler validates Twilio's signature
// before it updates a tenant-scoped message record.
router.post("/provider-status/twilio", require("../../platform/controllers/platformMessagingController").applyTwilioStatus);

router.use(protect);
router.use((req, res, next) => req.method === "GET" ? next() : requireVerifiedEmail(req, res, next));
router.post("/fee-reminders", authorize("admin", "accountant"), createLimiter({ windowMs: 60 * 60 * 1000, max: process.env.NODE_ENV === "test" ? 1000 : 6, keyFn: (r) => String(r.tenant?._id), message: "Too many reminder runs. Try again later." }), c.feeReminders);
router.use(authorize("admin"));
router.get("/", c.getMessaging);
router.put("/alerts", c.updateAlerts);
router.post("/deliveries/:id/refresh", createLimiter({
  windowMs: 60_000, max: 20, keyFn: (r) => String(r.tenant?._id), message: "Try again in a minute.",
}), c.refreshDelivery);
router.post("/test", createLimiter({ windowMs: 60 * 60 * 1000, max: process.env.NODE_ENV === "test" ? 1000 : 10, keyFn: (r) => String(r.tenant?._id) }), c.sendTest);

module.exports = router;
