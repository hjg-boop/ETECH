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
    const res = await fetch(url, options);
    if (res.ok) return { ok: true };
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

const twilio = async (channel, to, body) => {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_SMS_FROM: smsFrom, TWILIO_WHATSAPP_FROM: waFrom } = process.env;
  const from = channel === "whatsapp" ? waFrom : smsFrom;
  if (!sid || !token || !from) return { status: "failed", provider: "twilio", error: "Twilio settings are not complete" };
  const e164 = toE164(to);
  if (!e164) return { status: "failed", provider: "twilio", error: "Invalid phone number" };
  const form = new URLSearchParams({
    To: channel === "whatsapp" ? `whatsapp:${e164}` : e164,
    From: channel === "whatsapp" && !from.startsWith("whatsapp:") ? `whatsapp:${from}` : from,
    Body: body,
  });
  const r = await http(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  return r.ok ? { status: "sent", provider: "twilio" } : { status: "failed", provider: "twilio", error: r.error };
};

const sendPhoneRaw = async (channel, to, body) => {
  if (smsProvider() === "twilio") return twilio(channel, to, body);
  return consoleSend(channel, to, body);
};

module.exports = { toE164, sendEmailRaw, sendPhoneRaw, emailProvider, smsProvider };
