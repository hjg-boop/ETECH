process.env.NODE_ENV="test";
const test = require("node:test");
const assert = require("node:assert/strict");
const { toE164, sendEmailRaw, sendPhoneRaw } = require("../services/providers");
const { simpleEmail, esc } = require("../utils/emailTemplates");

const withEnv = async (env, fn) => {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  try { return await fn(); } finally { for (const k of Object.keys(env)) { if (k in saved) process.env[k] = saved[k]; else delete process.env[k]; } }
};
const withFetch = async (impl, fn) => { const real = global.fetch; global.fetch = impl; try { return await fn(); } finally { global.fetch = real; } };

test("E.164: Indian numbers get +91, existing country codes are kept, junk is rejected", () => {
  assert.equal(toE164("98765 43210"), "+919876543210");
  assert.equal(toE164("919876543210"), "+919876543210");
  assert.equal(toE164("+44 7700 900123"), "+447700900123");
  assert.equal(toE164("12345"), null);
  assert.equal(toE164(""), null);
  assert.equal(toE164(undefined), null);
});

test("email: console provider in development logs and reports sent; in production it reports skipped (never fakes success)", async () => {
  await withEnv({ EMAIL_PROVIDER: "console", NODE_ENV: "development" }, async () => assert.equal((await sendEmailRaw({ to: "a@b.c", subject: "s", text: "t" })).status, "sent"));
  await withEnv({ EMAIL_PROVIDER: "console", NODE_ENV: "production" }, async () => assert.equal((await sendEmailRaw({ to: "a@b.c", subject: "s", text: "t" })).status, "skipped"));
});

test("email: Resend request is shaped correctly and failures are reported, not thrown", async () => {
  await withEnv({ EMAIL_PROVIDER: "resend", RESEND_API_KEY: "re_key", EMAIL_FROM: "Portal <no-reply@x.com>" }, async () => {
    let seen;
    const ok = await withFetch(async (url, opts) => { seen = { url, opts }; return { ok: true }; }, () => sendEmailRaw({ to: "a@b.c", subject: "Hi", text: "T", html: "<p>T</p>" }));
    assert.equal(ok.status, "sent");
    assert.equal(seen.url, "https://api.resend.com/emails");
    assert.equal(seen.opts.headers.Authorization, "Bearer re_key");
    assert.deepEqual(JSON.parse(seen.opts.body), { from: "Portal <no-reply@x.com>", to: ["a@b.c"], subject: "Hi", text: "T", html: "<p>T</p>" });

    const bad = await withFetch(async () => ({ ok: false, status: 403, text: async () => "forbidden" }), () => sendEmailRaw({ to: "a@b.c", subject: "s", text: "t" }));
    assert.equal(bad.status, "failed");
    assert.match(bad.error, /403/);
    const boom = await withFetch(async () => { throw new Error("network down"); }, () => sendEmailRaw({ to: "a@b.c", subject: "s", text: "t" }));
    assert.deepEqual([boom.status, boom.error], ["failed", "network down"]);
  });
  await withEnv({ EMAIL_PROVIDER: "resend", RESEND_API_KEY: "", EMAIL_FROM: "" }, async () => assert.equal((await sendEmailRaw({ to: "a@b.c", subject: "s", text: "t" })).status, "failed"));
});

test("SMS/WhatsApp: Twilio request shape (basic auth, form body, whatsapp: prefix)", async () => {
  await withEnv({ NODE_ENV: "test", SMS_PROVIDER: "twilio", TWILIO_ACCOUNT_SID: "AC123", TWILIO_AUTH_TOKEN: "tok", TWILIO_SMS_FROM: "+15550001111", TWILIO_WHATSAPP_FROM: "+14155238886" }, async () => {
    let seen;
    const f = async (url, opts) => { seen = { url, opts }; return { ok: true }; };
    assert.equal((await withFetch(f, () => sendPhoneRaw("sms", "98765 43210", "Hello"))).status, "sent");
    assert.equal(seen.url, "https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json");
    assert.equal(seen.opts.headers.Authorization, `Basic ${Buffer.from("AC123:tok").toString("base64")}`);
    const sms = new URLSearchParams(seen.opts.body);
    assert.deepEqual([sms.get("To"), sms.get("From"), sms.get("Body")], ["+919876543210", "+15550001111", "Hello"]);

    await withFetch(f, () => sendPhoneRaw("whatsapp", "9876543210", "Hi"));
    const wa = new URLSearchParams(seen.opts.body);
    assert.deepEqual([wa.get("To"), wa.get("From")], ["whatsapp:+919876543210", "whatsapp:+14155238886"]);

    assert.equal((await withFetch(f, () => sendPhoneRaw("sms", "123", "x"))).status, "failed", "invalid number is not sent");
  });
  await withEnv({ SMS_PROVIDER: "twilio", TWILIO_ACCOUNT_SID: "", TWILIO_AUTH_TOKEN: "", TWILIO_SMS_FROM: "" }, async () => assert.equal((await sendPhoneRaw("sms", "9876543210", "x")).status, "failed"));
});

test("email template escapes everything", () => {
  const m = simpleEmail({ heading: "<script>x</script>", lines: ['a "quote" & <b>'], button: { text: "Go", url: 'https://x.com/?a="><img>' } });
  assert.ok(!m.html.includes("<script>") && !m.html.includes("<img>") && !m.html.includes("<b>"));
  assert.ok(m.text.includes("Go: https://x.com"));
  assert.equal(esc("<&>"), "&lt;&amp;&gt;");
});

test("generated parent passwords: readable alphabet, right length, not repeated", () => {
  const { randomPassword, ALPHABET } = require("../utils/passwords");
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const p = randomPassword(8);
    assert.equal(p.length, 8);
    assert.ok([...p].every((c) => ALPHABET.includes(c)));
    seen.add(p);
  }
  assert.ok(seen.size > 190, "effectively unique");
  assert.ok(!/[0OolI1]/.test(ALPHABET), "no look-alike characters");
});
