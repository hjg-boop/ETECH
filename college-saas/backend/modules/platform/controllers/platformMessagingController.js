const asyncHandler = require("express-async-handler");
const crypto = require("crypto");
const prisma = require("../../../services/db/prisma");
const { encrypt } = require("../../../utils/secretBox");
const providers = require("../../../services/providers");
const { toE164 } = providers;

const mask = (value) => value ? `••••${String(value).slice(-4)}` : "";
const safeView = (value = {}) => ({
  smsProvider: value.smsProvider || process.env.SMS_PROVIDER || "console",
  whatsappProvider: value.whatsappProvider || (process.env.SMS_PROVIDER === "twilio" ? "twilio" : "console"),
  twilioAccountSid: value.twilioAccountSid || process.env.TWILIO_ACCOUNT_SID || "",
  twilioSmsFrom: value.twilioSmsFrom || process.env.TWILIO_SMS_FROM || "",
  twilioWhatsappFrom: value.twilioWhatsappFrom || process.env.TWILIO_WHATSAPP_FROM || "",
  twilioAuthTokenSet: Boolean(value.twilioAuthToken || process.env.TWILIO_AUTH_TOKEN),
  twilioAuthTokenHint: mask(value.twilioAuthToken || process.env.TWILIO_AUTH_TOKEN),
  msg91Sender: value.msg91Sender || "",
  msg91AuthKeySet: Boolean(value.msg91AuthKey),
  msg91AuthKeyHint: mask(value.msg91AuthKey),
  templates: value.templates || { sms: {}, whatsapp: {} },
  publicApiUrl: process.env.PUBLIC_API_URL || "",
});

const getConfig = asyncHandler(async (_req, res) => {
  res.json({ success: true, data: safeView(await providers.platformMessagingConfig(true)) });
});

const saveConfig = asyncHandler(async (req, res) => {
  const old = await providers.platformMessagingConfig(true);
  const b = req.body || {};
  const smsProvider = ["console", "twilio", "msg91"].includes(b.smsProvider) ? b.smsProvider : null;
  const whatsappProvider = ["console", "twilio"].includes(b.whatsappProvider) ? b.whatsappProvider : null;
  if (!smsProvider || !whatsappProvider) { res.status(400); throw new Error("Choose Twilio, MSG91, or console for SMS and Twilio or console for WhatsApp."); }
  const templates = { sms: {}, whatsapp: {} };
  for (const channel of ["sms", "whatsapp"]) for (const event of ["attendance-absence", "attendance-correction", "fee-reminder", "mid-results-published", "canteen-order-ready", "canteen-low-balance", "canteen-topup-received", "canteen-limit-reached", "test"]) {
    const value = String(b.templates?.[channel]?.[event] || "").trim();
    if (value.length > 120) { res.status(400); throw new Error("Template IDs must be 120 characters or fewer."); }
    if (value) templates[channel][event] = value;
  }
  const next = {
    smsProvider, whatsappProvider,
    twilioAccountSid: String(b.twilioAccountSid || old.twilioAccountSid || "").trim(),
    twilioAuthToken: String(b.twilioAuthToken || old.twilioAuthToken || "").trim(),
    twilioSmsFrom: String(b.twilioSmsFrom || old.twilioSmsFrom || "").trim(),
    twilioWhatsappFrom: String(b.twilioWhatsappFrom || old.twilioWhatsappFrom || "").trim(),
    msg91AuthKey: String(b.msg91AuthKey || old.msg91AuthKey || "").trim(),
    msg91Sender: String(b.msg91Sender || old.msg91Sender || "").trim(),
    templates,
  };
  if (next.twilioAccountSid && !/^AC[0-9a-f]{32}$/i.test(next.twilioAccountSid)) { res.status(400); throw new Error("Enter a valid Twilio Account SID."); }
  if (smsProvider === "twilio" && (!next.twilioAccountSid || !next.twilioAuthToken || !next.twilioSmsFrom)) { res.status(400); throw new Error("Twilio SMS needs Account SID, Auth Token and SMS sender."); }
  if (whatsappProvider === "twilio" && (!next.twilioAccountSid || !next.twilioAuthToken || !next.twilioWhatsappFrom)) { res.status(400); throw new Error("Twilio WhatsApp needs Account SID, Auth Token and WhatsApp sender."); }
  if (smsProvider === "msg91" && (!next.msg91AuthKey || !next.msg91Sender || !templates.sms.test)) { res.status(400); throw new Error("MSG91 SMS needs authkey, sender ID and an approved test template ID."); }
  await prisma.platformMessagingConfig.upsert({
    where: { id: "global" },
    create: { id: "global", encryptedSettings: encrypt(JSON.stringify(next)), updatedById: req.platformAdmin.id },
    update: { encryptedSettings: encrypt(JSON.stringify(next)), updatedById: req.platformAdmin.id },
  });
  providers.clearPlatformMessagingConfig();
  res.json({ success: true, message: "Platform messaging settings saved", data: safeView(next) });
});

const sendTest = asyncHandler(async (req, res) => {
  const channel = req.body?.channel === "whatsapp" ? "whatsapp" : "sms";
  const to = toE164(req.body?.to);
  if (!to) { res.status(400); throw new Error("Enter a valid recipient number with country code or a 10-digit Indian number."); }
  const config = await providers.platformMessagingConfig(true);
  const selected = config[`${channel}Provider`] || "console";
  if (selected === "console") { res.status(409); throw new Error("Select and configure a real provider before sending a test."); }
  const result = await providers.sendPhoneRaw(channel, to, "ETECH provider test. Please ignore.", { event: "test", collegeName: "ETECH" });
  res.status(result.status === "sent" ? 200 : 502).json({ success: result.status === "sent", message: result.status === "sent" ? "Provider accepted the test message; check its delivery status." : result.error || "Test message failed", data: { status: result.status, provider: result.provider } });
});

const listMsg91Templates = asyncHandler(async (_req, res) => {
  const config = await providers.platformMessagingConfig(true);
  if (!config.msg91AuthKey) { res.status(409); throw new Error("Save an MSG91 authkey first."); }
  const response = await fetch("https://control.msg91.com/api/v5/flows", { headers: { authkey: config.msg91AuthKey, "Content-Type": "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) { res.status(502); throw new Error("MSG91 could not return the template list; verify the authkey in its console."); }
  const payload = await response.json();
  res.json({ success: true, data: Array.isArray(payload.data) ? payload.data.map((row) => ({ id: row.flow_id, name: row.flow_name })) : [] });
});

const applyTwilioStatus = asyncHandler(async (req, res) => {
  const config = await providers.platformMessagingConfig(true);
  const token = config.twilioAuthToken || process.env.TWILIO_AUTH_TOKEN;
  if (!token) return res.status(404).send("Status callback is not configured");
  const supplied = String(req.get("x-twilio-signature") || "");
  const url = `${req.protocol}://${req.get("host")}${req.originalUrl}`;
  let signed = url;
  for (const key of Object.keys(req.body || {}).sort()) signed += key + String(req.body[key] ?? "");
  const expected = crypto.createHmac("sha1", token).update(signed).digest("base64");
  const a = Buffer.from(expected); const b = Buffer.from(supplied);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(403).send("Invalid provider signature");
  const sid = String(req.body?.MessageSid || req.body?.SmsSid || "");
  const incoming = String(req.body?.MessageStatus || req.body?.SmsStatus || "").toLowerCase();
  const normalized = ({ queued: "sent", accepted: "sent", sending: "sent", sent: "sent", delivered: "delivered", read: "read", undelivered: "undelivered", failed: "provider-failed", canceled: "provider-failed" })[incoming];
  if (sid && normalized) {
    const prior = await prisma.messageDelivery.findFirst({ where: { provider: "twilio", providerMessageId: sid }, select: { id: true, status: true } });
    const rank = { queued: 0, sent: 1, "provider-failed": 2, undelivered: 2, delivered: 3, read: 4 };
    if (prior && (rank[normalized] ?? 0) > (rank[prior.status] ?? 0)) await prisma.messageDelivery.update({ where: { id: prior.id }, data: { status: normalized, error: normalized === "provider-failed" || normalized === "undelivered" ? String(req.body?.ErrorMessage || req.body?.ErrorCode || "Provider reported failure").slice(0, 500) : null } });
  }
  res.sendStatus(200);
});

module.exports = { getConfig, saveConfig, sendTest, listMsg91Templates, applyTwilioStatus };
