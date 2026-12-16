/**
 * Raw delivery providers. No SDKs: plain HTTPS calls, so nothing extra to install.
 *   EMAIL_PROVIDER = resend | console      (console = just log it; for development)
 *   SMS_PROVIDER   = twilio | console      (also used for WhatsApp)
 * Each function returns { status: "sent" | "skipped" | "failed", provider, error? } and never throws.
 */
const isProd = () => process.env.NODE_ENV === "production";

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
  console.log(`[${what}:console] to=${to} :: ${String(body).slice(0, 200)}`);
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
  "fee-reminder": "FEE",
  "mid-results-published": "RESULT",
  test: "TEST",
};
const templateFor = (channel, event) => {
  const key = contentKeys[event];
  return key && process.env[`TWILIO_${channel.toUpperCase()}_${key}_CONTENT_SID`];
};
const twilioSettings = () => {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token } = process.env;
  return {
    url: `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages`,
    configured: Boolean(sid && token),
    auth: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
  };
};
const phoneSetup = () => Object.fromEntries(["sms", "whatsapp"].map((channel) => [channel, {
  senderConfigured: smsProvider() === "twilio" && twilioSettings().configured &&
    Boolean(process.env[`TWILIO_${channel.toUpperCase()}_FROM`]),
  templates: Object.fromEntries(Object.keys(contentKeys).map((event) => [event, Boolean(templateFor(channel, event))])),
}]));

const twilio = async (channel, to, body, { event, collegeName } = {}) => {
  const settings = twilioSettings();
  const from = process.env[`TWILIO_${channel.toUpperCase()}_FROM`];
  if (!settings.configured || !from) return { status: "failed", provider: "twilio", error: "Twilio settings are not complete" };
  const e164 = toE164(to);
  if (!e164) return { status: "failed", provider: "twilio", error: "Invalid phone number" };
  const form = new URLSearchParams({
    To: channel === "whatsapp" ? `whatsapp:${e164}` : e164,
    From: channel === "whatsapp" && !from.startsWith("whatsapp:") ? `whatsapp:${from}` : from,
  });
  const template = templateFor(channel, event);
  if (template) {
    form.set("ContentSid", template);
    form.set("ContentVariables", JSON.stringify({ 1: String(collegeName || "Campus Cloud").replace(/\s+/g, " ").slice(0, 100) }));
  } else if (channel === "whatsapp" && (event || isProd())) {
    return { status: "failed", provider: "twilio", error: "Configure the approved WhatsApp template for this alert" };
  } else {
    form.set("Body", body);
  }
  const r = await http(`${settings.url}.json`, {
    method: "POST",
    headers: { Authorization: settings.auth, "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  return r.ok
    ? { status: "sent", provider: "twilio", providerMessageId: r.data?.sid }
    : { status: "failed", provider: "twilio", error: "Twilio rejected the request. Check the provider console." };
};

const phoneDeliveryStatus = async (messageId) => {
  const settings = twilioSettings();
  if (!settings.configured || !/^SM[0-9a-f]{32}$/i.test(messageId)) return null;
  const r = await http(`${settings.url}/${messageId}.json`, { headers: { Authorization: settings.auth } });
  return r.ok ? r.data?.status ?? null : null;
};

const sendPhoneRaw = async (channel, to, body, options) => {
  if (smsProvider() === "twilio") return twilio(channel, to, body, options);
  if (isProd()) return { status: "skipped", provider: "console", error: "Phone provider not configured" };
  // Keep test/dev simulations distinct from real provider deliveries.
  return { status: "sent", provider: "console" };
};

module.exports = { toE164, sendEmailRaw, sendPhoneRaw, emailProvider, smsProvider, phoneSetup, phoneDeliveryStatus };
