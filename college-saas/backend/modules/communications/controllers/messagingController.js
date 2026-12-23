const asyncHandler = require("express-async-handler");
const { getAlerts, smsUsageThisMonth, sendPhoneMessage, sendEmail, notifyParents } = require("../../../services/messaging");
const { emailProvider, smsProvider, phoneSetup, phoneDeliveryStatus, msg91DeliveryStatus, platformMessagingConfig } = require("../../../services/providers");
const { limitsFor, hasFeature } = require("../../../config/plans");

const { normalizePhone } = require("../../../utils/phone");
const { tenantUrl } = require("../../../utils/tenantUrl");
const { logActivity } = require("../../../utils/activity");

const fail = (res, code, msg) => {res.status(code);throw new Error(msg);};
const prisma = require("../../../services/db/prisma");

const deliverySelect = { id: true, channel: true, to: true, event: true, status: true, provider: true, error: true, providerMessageId: true, createdAt: true };
const deliveryView = ({ to, providerMessageId, ...row }) => ({ ...row, recipient: `••••${to.slice(-4)}`, canRefresh: Boolean(providerMessageId) });

const inr = (n) => `Rs.${Math.round(n).toLocaleString("en-IN")}`;

// @route GET /api/messaging   (admin)
const getMessaging = asyncHandler(async (req, res) => {
  const t = req.tenant;
  res.json({
    success: true,
    message: "Messaging",
    data: {
      alerts: await getAlerts(),
      available: hasFeature(t, "parentAlerts"),
      usage: { used: await smsUsageThisMonth(), limit: limitsFor(t).messages ?? null },
      providers: { email: emailProvider(), sms: smsProvider(), phone: phoneSetup(await platformMessagingConfig()) },
      deliveries: (await prisma.messageDelivery.findMany({
        where: { tenantId: String(t._id), channel: { in: ["sms", "whatsapp"] } },
        select: deliverySelect,
        orderBy: { createdAt: "desc" },
        take: 20,
      })).map(deliveryView)
    }
  });
});

// @route PUT /api/messaging/alerts   (admin)
const updateAlerts = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const current=await getAlerts();
  if(b.lateArrivalPolicy!==undefined&&!["flag","auto","approval"].includes(b.lateArrivalPolicy)) fail(res,400,"Invalid late arrival policy");
  if(b.absenceCutoff!==undefined&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.absenceCutoff)) fail(res,400,"Choose a valid daily attendance cutoff");
  const next = {
    lateArrivalPolicy:b.lateArrivalPolicy??current.lateArrivalPolicy,
    absenceCutoff:b.absenceCutoff??current.absenceCutoff,
    parentChannel: b.parentChannel === "whatsapp" ? "whatsapp" : "sms",
    parentResultAlerts: b.parentResultAlerts === true,
    parentAbsenceAlerts: b.parentAbsenceAlerts === true,
    parentFeeAlerts: b.parentFeeAlerts === true,
    whatsappNoticeSenders: [...new Set(String(b.whatsappNoticeSenders || "").split(/[\n,;]+/).map((value) => value.trim()).filter((value) => /^\+?[1-9]\d{7,14}$/.test(value)))].slice(0, 50),
    emailOnEnquiry: b.emailOnEnquiry !== false
  };
  if ((next.parentResultAlerts || next.parentFeeAlerts || next.parentAbsenceAlerts) && !hasFeature(req.tenant, "parentAlerts")) fail(res, 402, "Parent alerts are available on the Growth plan and above.");
  const tenantId=String(req.tenant._id);
  await prisma.$transaction(async tx=>{
    await tx.collegeSettings.upsert({where:{tenantId},create:{tenantId,alerts:next},update:{alerts:next}});
    await tx.auditLog.create({data:{id:require("../../../services/db/id").newId(),tenantId,userId:String(req.user.id||req.user._id),action:"Updated alert and late attendance settings",module:"attendance",entityType:"CollegeSettings",meta:{lateArrivalPolicy:next.lateArrivalPolicy,absenceCutoff:next.absenceCutoff,parentAbsenceAlerts:next.parentAbsenceAlerts}}});
  });
  res.json({ success: true, message: "Alert settings saved", data: next });
});

// @route POST /api/messaging/test   { channel: sms|whatsapp|email, to }   (admin)
const sendTest = asyncHandler(async (req, res) => {
  const { channel, to } = req.body || {};
  if (channel === "email") {
    if (!/^\S+@\S+\.\S+$/.test(to || "")) fail(res, 400, "Enter a valid email address");
    const r = await sendEmail({ to, subject: "Test message", text: "This is a test message from your college portal.", event: "test" });
    return res.json({ success: r.status === "sent", message: r.status === "sent" ? "Test email sent" : `Not sent: ${r.error || r.status}`, data: r });
  }
  if (!["sms", "whatsapp"].includes(channel)) fail(res, 400, "Channel must be sms, whatsapp or email");
  if (!normalizePhone(to)) fail(res, 400, "Enter a valid phone number");
  const r = await sendPhoneMessage({ to, channel, text: `Test message from ${req.tenant.name}.`, event: "test" });
  res.json({ success: r.status === "sent", message: r.status === "sent" ? (r.provider === "twilio" ? "Twilio accepted the test message. Check delivery status below." : "Test message simulated locally") : `Not sent: ${r.error || r.status}`, data: { status: r.status, provider: r.provider } });
});

// @route POST /api/messaging/fee-reminders   { dryRun? }   (admin, accountant)
const feeReminders = asyncHandler(async (req, res) => {
  const tenantId = String(req.tenant._id);
  let due;
  {
    const rows = await require("../../../services/db/prisma").$queryRaw`
      SELECT a."studentId", SUM(a."totalAmount" - a."paidAmount") AS due
      FROM student_fee_accounts a JOIN students s ON a."tenantId" = s."tenantId" AND a."studentId" = s.id
      WHERE a."tenantId" = ${tenantId} AND s."studentStatus" = 'active'
      GROUP BY a."studentId" HAVING SUM(a."totalAmount" - a."paidAmount") > 0
    `;
    due = new Map(rows.map((row) => [row.studentId, Number(row.due)]));
  }

  const ids = [...due.keys()];
  if (req.body?.dryRun) {
    return res.json({ success: true, message: "Preview", data: { students: ids.length, totalDue: [...due.values()].reduce((a, b) => a + b, 0), enabled: (await getAlerts()).parentFeeAlerts } });
  }
  if (!(await getAlerts()).parentFeeAlerts) fail(res, 400, "Fee reminders to parents are switched off. Turn them on under Alerts & Messaging.");
  const college = req.tenant.name;
  const link = tenantUrl(req.tenant, "/fee-details");
  const summary = await notifyParents({
    studentIds: ids, kind: "fee", event: "fee-reminder",
    build: (kids) => `${college}: fee reminder. ${kids.map((k) => `${k.user?.name || k.rollNumber} - ${inr(due.get(String(k._id)))} pending`).join("; ")}. Please pay at the accounts office. Fee details: ${link}`
  });
  await logActivity(req, { action: `Sent fee reminders (${summary.sent} sent)`, module: "fees" });
  res.json({ success: true, message: `Reminders sent to ${summary.sent} parent${summary.sent === 1 ? "" : "s"}`, data: summary });
});

const refreshDelivery = asyncHandler(async (req, res) => {
  const where = { id: req.params.id, tenantId: String(req.tenant._id) };
  const row = await prisma.messageDelivery.findFirst({ where, select: deliverySelect });
  if (!row?.providerMessageId || !["twilio", "msg91"].includes(row.provider)) fail(res, 404, "Provider delivery record not found");
  const config = await platformMessagingConfig();
  const status = row.provider === "twilio" ? await phoneDeliveryStatus(row.providerMessageId, config) : await msg91DeliveryStatus(row.providerMessageId, config);
  if (!status) fail(res, 502, `${row.provider} did not return a delivery status`);
  const normalized = String(status).toLowerCase();
  const recorded = { delivered: "delivered", success: "delivered", undelivered: "undelivered", failed: "provider-failed", rejected: "provider-failed", read: "read", canceled: "provider-failed", queued: "sent", sent: "sent" }[normalized];
  if (recorded) {
    const rank = { queued: 0, sent: 1, "provider-failed": 2, undelivered: 2, delivered: 3, read: 4 };
    const priorRank = rank[row.status] ?? 0;
    if ((rank[recorded] ?? 0) > priorRank) await prisma.messageDelivery.updateMany({ where: { ...where, status: row.status }, data: { status: recorded } });
  }
  const current = await prisma.messageDelivery.findFirst({ where, select: deliverySelect });
  if (!current) fail(res, 404, "Delivery record no longer exists");
  res.json({ success: true, message: `Provider status: ${status}`, data: deliveryView(current) });
});

module.exports = { getMessaging, updateAlerts, sendTest, feeReminders, refreshDelivery };
