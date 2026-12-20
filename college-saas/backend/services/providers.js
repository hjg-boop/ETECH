/**
 * Raw delivery providers. No SDKs: plain HTTPS calls, so nothing extra to install.
 *   EMAIL_PROVIDER = resend | console      (console = just log it; for development)
 *   SMS_PROVIDER   = twilio | console      (also used for WhatsApp)
 * Each function returns { status: "sent" | "skipped" | "failed", provider, error? } and never throws.
 */
const isProd = () => process.env.NODE_ENV === "production";
let platformConfigCache = { at: 0, value: null };

const platformMessagingConfig = async (force = false) => {
  if (process.env.NODE_ENV === "test" || (!process.env.DATABASE_URL && process.env.NODE_ENV !== "production")) return {};
  if (!force && platformConfigCache.value && Date.now() - platformConfigCache.at < 15_000) return platformConfigCache.value;
  try {
    const row = await require("./db/prisma").platformMessagingConfig.findUnique({ where: { id: "global" } });
    if (!row?.encryptedSettings) return platformConfigCache.value || {};
    const { decrypt } = require("../utils/secretBox");
    const value = JSON.parse(decrypt(row.encryptedSettings));
    platformConfigCache = { at: Date.now(), value };
    return value;
  } catch (error) {
    // Local/unit tests may run before the additive migration is applied.
    if (error.code === "P2021" || error.code === "P2022") return platformConfigCache.value || {};
    throw error;
  }
};

// +91 handling: 10 digits -> +91..., 12 digits starting 91 -> +91..., "+" numbers kept. null if not plausible.
const toE164 = (phone, defaultCountry = "91") => {
  const raw = String(phone ?? "").trim();
  const digits = raw.replace(/[^\d]/g, "");
  if (raw.startsWith("+")) return digits.length >= 10 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 10) return `+${defaultCountry}${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return `+${digits}`;
  return null;
};

const consoleSend = (what, to, body) => {
  console.log(JSON.stringify({event:"development_delivery",channel:what}));
  // In production "console" means nothing really went out - report that honestly (and don't bill it as usage).
  return { status: isProd() ? "skipped" : "sent", provider: "console", error: isProd() ? "Provider not configured" : undefined };
};

const http = async (url, options) => {
  try {
    const res = await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
    if (res.ok) return { ok: true, data: await res.json?.().catch(() => null) };
    const text = await res.text().catch(() => "");
    return { ok: false, error: `HTTP ${res.status} ${text.slice(0, 200)}` };
  } catch (e) {
    return { ok: false, error: e.message };
  }
};

const emailProvider = () => (process.env.EMAIL_PROVIDER || "console").toLowerCase();
const smsProvider = () => (process.env.SMS_PROVIDER || "console").toLowerCase();

const sendEmailRaw = async ({ to, subject, text, html }) => {
  if (emailProvider() === "resend") {
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) return { status: "failed", provider: "resend", error: "RESEND_API_KEY / EMAIL_FROM not set" };
    const r = await http("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, text, html }),
    });
    return r.ok ? { status: "sent", provider: "resend" } : { status: "failed", provider: "resend", error: r.error };
  }
  return consoleSend("email", to, `${subject} - ${text}`);
};

const contentKeys = {
  "attendance-absence": "ABSENCE",
  "attendance-correction": "ABSENCE_CORRECTION",
  "fee-reminder": "FEE",
  "mid-results-published": "RESULT",
  test: "TEST",
};
const templateFor = (channel, event, config = {}) => {
  const key = contentKeys[event];
  const configured = config.templates?.[channel]?.[event];
  return configured || (key && process.env[`TWILIO_${channel.toUpperCase()}_${key}_CONTENT_SID`]);
};
const twilioSettings = (config = {}) => {
  const sid = config.twilioAccountSid || process.env.TWILIO_ACCOUNT_SID;
  const token = config.twilioAuthToken || process.env.TWILIO_AUTH_TOKEN;
  return {
    url: `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages`,
    configured: Boolean(sid && token),
    auth: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
  };
};
const phoneSetup = (config = {}) => Object.fromEntries(["sms", "whatsapp"].map((channel) => {
  const provider = config[`${channel}Provider`] || smsProvider();
  const sender = channel === "whatsapp" ? config.twilioWhatsappFrom || process.env.TWILIO_WHATSAPP_FROM : config.twilioSmsFrom || process.env.TWILIO_SMS_FROM;
  const senderConfigured = provider === "twilio"
    ? twilioSettings(config).configured && Boolean(sender)
    : provider === "msg91" && channel === "sms"
      ? Boolean(config.msg91AuthKey && config.msg91Sender && config.templates?.sms?.test)
      : false;
  return [channel, {
    provider,
    senderConfigured,
    templates: Object.fromEntries(Object.keys(contentKeys).map((event) => [event, Boolean(templateFor(channel, event, config))])),
  }];
}));

const twilio = async (channel, to, body, { event, collegeName } = {}, config = {}) => {
  const settings = twilioSettings(config);
  const from = channel === "whatsapp" ? config.twilioWhatsappFrom || process.env.TWILIO_WHATSAPP_FROM : config.twilioSmsFrom || process.env.TWILIO_SMS_FROM;
  if (!settings.configured || !from) return { status: "failed", provider: "twilio", error: "Twilio settings are not complete" };
  const e164 = toE164(to);
  if (!e164) return { status: "failed", provider: "twilio", error: "Invalid phone number" };
  const form = new URLSearchParams({
    To: channel === "whatsapp" ? `whatsapp:${e164}` : e164,
    From: channel === "whatsapp" && !from.startsWith("whatsapp:") ? `whatsapp:${from}` : from,
  });
  const template = templateFor(channel, event, config);
  if (template) {
    form.set("ContentSid", template);
    form.set("ContentVariables", JSON.stringify({ 1: String(collegeName || "Campus Cloud").replace(/\s+/g, " ").slice(0, 100) }));
  } else if (channel === "whatsapp" && (event || isProd())) {
    return { status: "failed", provider: "twilio", error: "Configure the approved WhatsApp template for this alert" };
  } else {
    form.set("Body", body);
  }
  const apiBase = String(process.env.PUBLIC_API_URL || "").replace(/\/$/, "");
  if (apiBase) form.set("StatusCallback", `${apiBase}/api/messaging/provider-status/twilio`);
  const r = await http(`${settings.url}.json`, {
    method: "POST",
    headers: { Authorization: settings.auth, "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  return r.ok
    ? { status: "sent", provider: "twilio", providerMessageId: r.data?.sid }
    : { status: "failed", provider: "twilio", error: "Twilio rejected the request. Check the provider console." };
};

const msg91 = async (channel, to, body, { event } = {}, config = {}) => {
  if (channel !== "sms") return { status: "failed", provider: "msg91", error: "MSG91 WhatsApp sending is not enabled for this account" };
  const authKey = config.msg91AuthKey;
  const templateId = config.templates?.sms?.[event];
  if (!authKey || !config.msg91Sender || !templateId) return { status: "failed", provider: "msg91", error: "Configure MSG91 authkey, sender ID and the approved DLT template for this alert" };
  const e164 = toE164(to);
  if (!e164) return { status: "failed", provider: "msg91", error: "Invalid phone number" };
  const recipients = [{ mobiles: e164.replace(/^\+/, ""), VAR1: String(body).slice(0, 900) }];
  const r = await http("https://control.msg91.com/api/v5/flow", {
    method: "POST", headers: { authkey: authKey, accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ template_id: templateId, sender: config.msg91Sender, recipients, realTimeResponse: "1" }),
  });
  const requestId = r.data?.request_id || r.data?.requestId || r.data?.data?.request_id || r.data?.data?.requestId;
  return r.ok && String(r.data?.type || "").toLowerCase() === "success"
    ? { status: "sent", provider: "msg91", providerMessageId: requestId }
    : { status: "failed", provider: "msg91", error: r.ok ? "MSG91 did not accept the message" : "MSG91 rejected the request. Check its console and DLT settings." };
};

const phoneDeliveryStatus = async (messageId, config = {}) => {
  const settings = twilioSettings(config);
  if (!settings.configured || !/^SM[0-9a-f]{32}$/i.test(messageId)) return null;
  const r = await http(`${settings.url}/${messageId}.json`, { headers: { Authorization: settings.auth } });
  return r.ok ? r.data?.status ?? null : null;
};

const msg91DeliveryStatus = async (requestId, config = {}) => {
  if (!config.msg91AuthKey || !requestId) return null;
  const day = new Date().toISOString().slice(0, 10);
  const url = `https://control.msg91.com/api/v5/report/logs/p/sms?startDate=${day}&endDate=${day}&requestId=${encodeURIComponent(requestId)}&fields=status,requestId,failureReason`;
  const r = await http(url, { method: "POST", headers: { authkey: config.msg91AuthKey, accept: "application/json" } });
  const rows = r.data?.data || r.data?.report || [];
  const status = Array.isArray(rows) ? rows[0]?.status : null;
  return status ? String(status).toLowerCase() : null;
};

const sendPhoneRaw = async (channel, to, body, options) => {
  const config = await platformMessagingConfig();
  const provider = config[`${channel}Provider`] || smsProvider();
  if (provider === "twilio") return twilio(channel, to, body, options, config);
  if (provider === "msg91") return msg91(channel, to, body, options, config);
  if (isProd()) return { status: "skipped", provider: "console", error: "Phone provider not configured" };
  // Keep test/dev simulations distinct from real provider deliveries.
  return { status: "sent", provider: "console" };
};

module.exports = { toE164, sendEmailRaw, sendPhoneRaw, emailProvider, smsProvider, phoneSetup, phoneDeliveryStatus, msg91DeliveryStatus, platformMessagingConfig, clearPlatformMessagingConfig: () => { platformConfigCache = { at: 0, value: null }; } };
