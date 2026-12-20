

const { sendEmailRaw, sendPhoneRaw } = require("./providers");
const { limitsFor, hasFeature } = require("../config/plans");

const { readCollegeSettings } = require("./db/collegeSettings");
const { newId } = require("./db/id");
const { getTenant, getTenantId } = require("../utils/tenantContext");
const { normalizePhone } = require("../utils/phone");

const monthStart = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

const log = async (channel, to, event, r) => {
  try {
    const data = { channel, to, event, status: r.status, provider: r.provider, error: r.error, providerMessageId: r.providerMessageId };
    {
      const tenantId = getTenantId();
      if (tenantId) await require("./db/prisma").messageDelivery.create({ data: { ...data, tenantId: String(tenantId), id: newId() } });
    }

  } catch (error) {
    console.error(JSON.stringify({event:"message_log_failed"}));
  }
};

/** Email never counts against the SMS/WhatsApp cap. Never throws. */
const sendEmail = async ({ to, subject, text, html, event = "email" }) => {
  if (!to) return { status: "skipped", error: "No recipient" };
  const r = await sendEmailRaw({ to, subject, text, html });
  if (r.status === "failed") console.error(JSON.stringify({event:"email_delivery_failed"}));
  await log("email", to, event, r);
  return r;
};

const smsUsageThisMonth = () => {

  const tenantId = getTenantId();
  if (!tenantId) throw new Error("College context is missing");
  return require("./db/prisma").messageDelivery.count({
    where: { tenantId: String(tenantId), channel: { in: ["sms", "whatsapp"] }, status: { in: ["sent", "delivered", "undelivered", "provider-failed", "read"] }, createdAt: { gte: monthStart() } }
  });
};

const getAlerts = async () => {
  const s = await readCollegeSettings();
  return { lateArrivalPolicy:"flag", absenceCutoff:"17:00", parentChannel: "sms", parentResultAlerts: false, parentAbsenceAlerts: false, parentFeeAlerts: false, emailOnEnquiry: true, ...(s?.alerts || {}) };
};

/**
 * Send one SMS/WhatsApp to a phone number on behalf of the current college, honouring the plan feature and
 * the monthly cap. Returns { status, error? }.
 */
const sendPhoneMessage = async ({ to, text, channel = "sms", event }) => {
  const tenant = getTenant();
  if (tenant && !hasFeature(tenant, "parentAlerts")) return { status: "skipped", error: "Parent alerts are not included in this plan" };
  const limit = tenant ? limitsFor(tenant).messages : null;
  if (limit !== null && limit !== undefined) {
    const used = await smsUsageThisMonth();
    if (used >= limit) {
      const r = { status: "skipped", error: `Monthly message limit reached (${limit})` };
      await log(channel, to, event, r);
      return r;
    }
  }
  let r = await sendPhoneRaw(channel, to, text, { event, collegeName: tenant?.name });
  if(["attendance-absence","attendance-correction"].includes(event)&&r.provider==="console")r={...r,status:"skipped"};
  await log(channel, to, event, r);
  return r;
};

/**
 * Message the parents of the given students (deduplicated by phone, so siblings don't get two texts).
 * `kind` is "result", "fee" or "absence" and must be switched on in the college's alert settings, unless force=true (tests).
 * `build(studentsOfThatParent) -> text`.
 */
const notifyParents = async ({ studentIds, kind, event, build, force = false }) => {
  const alerts = await getAlerts();
  const enabled = {
    result: alerts.parentResultAlerts,
    fee: alerts.parentFeeAlerts,
    absence: alerts.parentAbsenceAlerts,
  }[kind];
  const summary = { enabled: Boolean(enabled || force), parents: 0, sent: 0, skipped: 0, failed: 0, noPhone: 0 };
  if (!summary.enabled) return summary;

  const students =
  (await require("./db/prisma").student.findMany({
    where: { tenantId: String(getTenantId()), id: { in: studentIds.map(String) } },
    include: { user: { select: { name: true } } }
  })).map((student) => ({ ...student, _id: student.id }));

  const channel = alerts.parentChannel === "whatsapp" ? "whatsapp" : "sms";
  const consents = await require("./db/prisma").messagingConsent.findMany({
    where:{tenantId:String(getTenantId()),studentId:{in:studentIds.map(String)},channel,granted:true},
    select:{studentId:true}
  });
  const allowed = new Set(consents.map(c=>c.studentId));
  const byPhone = new Map();
  students.forEach((s) => {
    if(!allowed.has(s.id)) {summary.skipped++;return;}
    const phone = normalizePhone(s.parentPhone);
    if (!phone) {summary.noPhone += 1;return;}
    if (!byPhone.has(phone)) byPhone.set(phone, []);
    byPhone.get(phone).push(s);
  });
  summary.parents = byPhone.size;

  for (const [phone, kids] of byPhone) {
    // eslint-disable-next-line no-await-in-loop
    const r = await sendPhoneMessage({ to: phone, text: build(kids), channel: alerts.parentChannel === "whatsapp" ? "whatsapp" : "sms", event });
    if (r.status === "sent") summary.sent += 1;else if (r.status === "failed") summary.failed += 1;else summary.skipped += 1;
    if (r.error && r.status !== "sent") summary.lastError = r.error;
  }
  return summary;
};

module.exports = { sendEmail, sendPhoneMessage, notifyParents, getAlerts, smsUsageThisMonth, monthStart };
