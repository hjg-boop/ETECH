const asyncHandler = require("express-async-handler");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { normalizePhone } = require("../../../utils/phone");
const { readCollegeSettings } = require("../../../services/db/collegeSettings");
const { sendEmail, sendPhoneMessage, getAlerts } = require("../../../services/messaging");
const { simpleEmail } = require("../../../utils/emailTemplates");
const { tenantUrl } = require("../../../utils/tenantUrl");

const { newId } = require("../../../services/db/id");
const pg = () => require("../../../services/db/prisma");
const pgScope = (req) => ({ tenantId: String(req.tenant._id) });

const STATUSES = ["new", "contacted", "admitted", "closed"];
const APPLICATION_STATUSES = ["submitted", "under_review", "shortlisted", "selected", "waitlisted", "rejected"];
const applicationTokenHash = (token) => crypto.createHash("sha256").update(String(token || "")).digest("hex");
const validApplicationToken = (token, hash) => {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,60}$/.test(token) || !hash) return false;
  const supplied = Buffer.from(applicationTokenHash(token)); const expected = Buffer.from(hash);
  return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
};
const clean = (v, max) => typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
// @desc  Public admission enquiry form (parents / prospective students)
// @route POST /api/enquiries            (public; tenant from X-Tenant / subdomain)
const createEnquiry = asyncHandler(async (req, res) => {
  const b = req.body || {};
  // Honeypot: real people never see/fill this field. Pretend success so bots learn nothing.
  if (b.website) return res.status(201).json({ success: true, message: "Thank you! We will contact you soon.", data: {} });

  const name = clean(b.name, 100);
  const phone = normalizePhone(b.phone);
  const email = clean(b.email, 120).toLowerCase();
  if (name.length < 2) {res.status(400);throw new Error("Please enter your name.");}
  if (!phone) {res.status(400);throw new Error("Please enter a valid phone number (10 digits or more).");}
  if (email && !/^\S+@\S+\.\S+$/.test(email)) {res.status(400);throw new Error("Please enter a valid email, or leave it empty.");}

  // Same phone twice within a day = same person pressing Submit again: keep one record.
  const data = {
    name, phone, email: email || undefined, course: clean(b.course, 120) || undefined,
    message: clean(b.message, 1000) || undefined, isParent: b.isParent === true || b.isParent === "true"
  };
  const cutoff = new Date(Date.now() - 86400000);
  let created;
  {
    const where = { ...pgScope(req), phone, createdAt: { gt: cutoff } };
    created = await require("../../operations/services/operations").serializable(async (tx) => {
      const duplicate = await tx.admissionEnquiry.findFirst({ where, select: { id: true } });
      return duplicate ? null : tx.admissionEnquiry.create({ data: { ...data, ...pgScope(req), id: newId() } });
    });
  }

  if (created) {
    // Tell the college straight away (fire-and-forget: the visitor must never wait for, or fail because of, email).
    (async () => {
      const alerts = await getAlerts();
      if (alerts.emailOnEnquiry === false) return;
      const settings = await readCollegeSettings();
      const to = settings?.email || req.tenant.ownerEmail;
      if (!to) return;
      const mail = simpleEmail({
        heading: "New admission enquiry",
        lines: [`${created.name}${created.isParent ? " (parent/guardian)" : ""} asked about admission.`, `Phone: ${created.phone}`, created.email ? `Email: ${created.email}` : "", created.course ? `Course: ${created.course}` : "", created.message ? `Message: ${created.message}` : ""].filter(Boolean),
        button: { text: "Open enquiries", url: tenantUrl(req.tenant, "/admin/enquiries") }
      });
      await sendEmail({ to, subject: `New admission enquiry: ${created.name}`, ...mail, event: "enquiry-alert" });
    })().catch((err) => console.error("enquiry alert failed", err.message));
  }
  res.status(201).json({ success: true, message: "Thank you! The college will contact you soon.", data: {} });
});

const createApplication = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const name = clean(b.name, 100); const phone = normalizePhone(b.phone);
  const email = clean(b.email, 254).toLowerCase(); const course = clean(b.course, 120);
  if (name.length < 2 || !phone || !/^\S+@\S+\.\S+$/.test(email) || !course) { res.status(400); throw new Error("Enter the applicant name, valid phone and email, and course."); }
  if (!req.file) { res.status(400); throw new Error("Upload one transcript or supporting document (PDF, DOC, or DOCX)."); }
  if (process.env.NODE_ENV === "production" && (process.env.FILE_STORAGE_PROVIDER || "local").toLowerCase() === "local") {
    res.status(503); throw new Error("Secure persistent file storage must be configured before online applications can accept documents.");
  }
  const { storeFile } = require("../../../services/fileStorage");
  const document = await storeFile(req, { buffer: req.file.buffer, originalName: req.file.originalname, mimeType: req.file.mimetype, folder: "admissions" });
  const id = newId(); const applicationNumber = `APP-${new Date().getFullYear()}-${id.slice(-8).toUpperCase()}`;
  const accessToken = crypto.randomBytes(32).toString("base64url");
  const qualification = clean(b.qualification, 120);
  let created;
  try {
    created = await pg().admissionEnquiry.create({ data: {
      id, ...pgScope(req), name, phone, email, course, isParent: false,
      guardianName: clean(b.guardianName, 120) || null, parentPhone: normalizePhone(b.parentPhone) || null,
      message: qualification ? `Previous qualification: ${qualification}` : null,
      applicationNumber, applicationStatus: "submitted", applicationTokenHash: applicationTokenHash(accessToken), applicationDocument: { fileName: clean(req.file.originalname, 180), fileUrl: document.url, publicId: document.publicId, resourceType: document.resourceType, provider: document.provider, fileSize: req.file.size, uploadedAt: new Date().toISOString() },
    } });
  } catch (error) {
    await require("../../../services/fileStorage").deleteStoredFile(document).catch((cleanupError) => console.error("Could not clean up rejected admissions upload", cleanupError.message));
    throw error;
  }
  res.status(201).json({ success: true, message: "Application submitted", data: { applicationNumber: created.applicationNumber, accessToken, feeAmount: Number(created.applicationFeeAmount || 0), feeStatus: created.applicationFeeStatus } });
});

const findApplicationByToken = async (req, applicationNumber, token) => {
  const application = await pg().admissionEnquiry.findFirst({ where: { ...pgScope(req), applicationNumber } });
  if (!application || !validApplicationToken(token, application.applicationTokenHash)) return null;
  return application;
};

const applicationPaymentStatus = asyncHandler(async (req, res) => {
  const application = await findApplicationByToken(req, clean(req.body?.applicationNumber, 40), req.body?.accessToken);
  if (!application) { res.status(404); throw new Error("Application reference or access token is invalid."); }
  const latest = await pg().admissionPayment.findFirst({ where: { tenantId: pgScope(req).tenantId, applicationId: application.id }, orderBy: { createdAt: "desc" }, select: { status: true, createdAt: true } });
  res.json({ success: true, message: "Application payment status", data: { feeAmount: Number(application.applicationFeeAmount || 0), feeStatus: application.applicationFeeStatus, latestPayment: latest } });
});

const createApplicationPaymentOrder = asyncHandler(async (req, res) => {
  const application = await findApplicationByToken(req, clean(req.body?.applicationNumber, 40), req.body?.accessToken);
  if (!application) { res.status(404); throw new Error("Application reference or access token is invalid."); }
  if (application.applicationFeeStatus === "paid") { res.status(409); throw new Error("The application fee is already paid."); }
  const amount = Number(application.applicationFeeAmount || 0);
  if (!Number.isFinite(amount) || amount <= 0) { res.status(400); throw new Error("The college has not set an application fee for this application."); }
  const tenantId = pgScope(req).tenantId;
  const adapter=require('../../../services/paymentGateway');
  const creds=adapter.fromConfig(await pg().paymentGateway.findUnique({where:{tenantId}}));
  if(!creds){res.status(503);throw new Error('Online payments are not configured for this college.');}
  const paise=adapter.paise(application.applicationFeeAmount);
  if(paise<100){res.status(400);throw new Error('Application fee must be at least ₹1.');}
  const id=newId();
  const order=await adapter.createOrder(creds,{id,amount:paise,receipt:'app_'+id,notes:{tenantId,applicationId:application.id},tenantId,kind:'admission',customer:{name:application.name,email:application.email,phone:application.phone}});
  await pg().admissionPayment.create({data:{id,tenantId,applicationId:application.id,amount,razorpayOrderId:order.id,...adapter.orderFields(creds)}});
  res.status(201).json({success:true,message:'Secure checkout created',data:{...adapter.publicCheckout(creds,order),amount:paise,currency:'INR',collegeName:req.tenant.name,applicationNumber:application.applicationNumber}});
});

const verifyApplicationPayment = asyncHandler(async (req, res) => {
  const application = await findApplicationByToken(req, clean(req.body?.applicationNumber, 40), req.body?.accessToken);
  if (!application) { res.status(404); throw new Error("Application reference or access token is invalid."); }
  const orderId = String(req.body?.razorpay_order_id || ""); const paymentId = String(req.body?.razorpay_payment_id || ""); const signature = String(req.body?.razorpay_signature || "");
  const tenantId = pgScope(req).tenantId;
  const payment = await pg().admissionPayment.findFirst({ where: { tenantId, applicationId: application.id, razorpayOrderId: orderId } });
  if (!payment) { res.status(404); throw new Error("Payment order was not found for this application."); }
  if (payment.status === "paid") return res.json({ success: true, message: "Application fee already recorded", data: { feeStatus: "paid" } });
  const adapter=require('../../../services/paymentGateway');
  const creds=adapter.fromConfig(await pg().paymentGateway.findUnique({where:{tenantId}}),{existing:true});
  if(!creds){res.status(503);throw new Error('Payment verification is unavailable.');}
  adapter.assertOrder(payment,creds);
  const verified=await adapter.verifyClient(creds,orderId,paymentId,signature);
  const providerPayment=await adapter.fetchPayment(creds,orderId,verified.id);
  if(providerPayment.order_id!==orderId||providerPayment.currency!=='INR'||providerPayment.amount!==adapter.paise(payment.amount)||providerPayment.status!=='captured'){res.status(409);throw new Error('The provider has not confirmed the application fee.');}
  await require("../../operations/services/operations").serializable(async (tx) => {
    const current = await tx.admissionPayment.findFirst({ where: { tenantId, id: payment.id } });
    if (current.status === "paid") return;
    const target=await tx.admissionEnquiry.findFirst({where:{tenantId,id:application.id}});
    if(target.applicationFeeStatus==="paid")throw require("../../operations/services/operations").fail(409,"Application already paid; reconcile duplicate payment");
    await tx.admissionPayment.update({ where: { tenantId_id: { tenantId, id: payment.id } }, data: { status: "paid", razorpayPaymentId: String(verified.id) } });
    await tx.admissionEnquiry.update({ where: { tenantId_id: { tenantId, id: application.id } }, data: { applicationFeeStatus: "paid" } });
  });
  res.json({ success: true, message: "Application fee payment verified", data: { feeStatus: "paid" } });
});

// @route GET /api/enquiries   (admin)   ?status=&q=&page=&limit=
const listEnquiries = asyncHandler(async (req, res) => {
  const { status, q, page = 1, limit = 25, applications } = req.query;
  {
    const scope = pgScope(req);
    const where = { ...scope };
    if (applications === "true") where.applicationStatus = { not: "enquiry" };
    if (STATUSES.includes(status)) where.status = status;
    if (q) {
      const contains = String(q).slice(0, 160).replace(/[\\%_]/g, "\\$&");
      where.OR = ["name", "phone", "email", "course"].map((field) => ({ [field]: { contains, mode: "insensitive" } }));
    }
    const p = Math.max(1, Math.min(100000, Math.trunc(Number(page) || 1)));
    const take = Math.min(100, Math.max(1, Math.trunc(Number(limit) || 25)));
    const prisma = pg();
    const [items, total, counts] = await prisma.$transaction([
    prisma.admissionEnquiry.findMany({ where, skip: (p - 1) * take, take, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
    prisma.admissionEnquiry.count({ where }),
    prisma.admissionEnquiry.groupBy({ by: ["status"], where: scope, _count: { _all: true } })]
    );
    return res.json({ success: true, message: "Enquiries", data: {
        items: items.map(({ applicationTokenHash, ...row }) => ({ ...row, _id: row.id })), total, page: p,
        counts: Object.fromEntries(counts.map((row) => [row.status, row._count._all]))
      } });
  }
});

// @route PATCH /api/enquiries/:id   (admin)  { status?, notes? }
const updateEnquiry = asyncHandler(async (req, res) => {
  {
    const data = {};
    if (req.body.status !== undefined) {
      if (!STATUSES.includes(req.body.status)) {res.status(400);throw new Error("Unknown status");}
      data.status = req.body.status;
      if (req.body.status === "contacted") data.lastContactAt = new Date();
    }
    if (req.body.applicationStatus !== undefined) {
      if (!APPLICATION_STATUSES.includes(req.body.applicationStatus)) { res.status(400); throw new Error("Choose a valid application decision."); }
      data.applicationStatus = req.body.applicationStatus;
    }
    if (req.body.entranceScore !== undefined) {
      const score = Number(req.body.entranceScore);
      if (!Number.isFinite(score) || score < 0 || score > 1000) { res.status(400); throw new Error("Enter a merit score from 0 to 1000."); }
      data.entranceScore = score;
    }
    if (req.body.applicationFeeAmount !== undefined) {
      const fee = Number(req.body.applicationFeeAmount);
      if (!Number.isFinite(fee) || fee < 0 || fee > 100000) { res.status(400); throw new Error("Enter an application fee from ₹0 to ₹100,000."); }
      data.applicationFeeAmount = fee;
      const existing = await pg().admissionEnquiry.findFirst({ where: { ...pgScope(req), id: req.params.id }, select: { applicationFeeStatus: true } });
      if (existing?.applicationFeeStatus === "paid") { res.status(409); throw new Error("A paid application fee cannot be changed."); }
      const openOrder = await pg().admissionPayment.findFirst({ where: { tenantId: pgScope(req).tenantId, applicationId: req.params.id, status: "created" }, select: { id: true } });
      if (openOrder) { res.status(409); throw new Error("An application payment is in progress. Wait for it to be verified before changing the fee."); }
      data.applicationFeeStatus = fee === 0 ? "not_required" : "pending";
    }
    if (req.body.notes !== undefined) data.notes = clean(req.body.notes, 1000);
    if (req.body.followUpAt !== undefined) {
      if (req.body.followUpAt === null || req.body.followUpAt === "") data.followUpAt = null;
      else {
        const followUpAt = new Date(req.body.followUpAt);
        if (!Number.isFinite(followUpAt.getTime())) {res.status(400);throw new Error("Enter a valid follow-up date");}
        data.followUpAt = followUpAt;
      }
    }
    try {
      const row = await pg().admissionEnquiry.update({ where: { ...pgScope(req), id: req.params.id }, data });
      const { applicationTokenHash, ...safeRow } = row;
      return res.json({ success: true, message: "Enquiry updated", data: { ...safeRow, _id: row.id } });
    } catch (error) {
      if (error.code === "P2025") {res.status(404);throw new Error("Enquiry not found");}
      throw error;
    }
  }
});

const enrollApplication = asyncHandler(async (req, res) => {
  const tenantId = pgScope(req).tenantId;
  const applicant = await pg().admissionEnquiry.findFirst({ where: { tenantId, id: String(req.params.id) } });
  if (!applicant) { res.status(404); throw new Error("Application not found in this college."); }
  if (applicant.applicationStatus !== "selected") { res.status(409); throw new Error("Only selected applicants can be enrolled. Mark the application selected first."); }
  if (!applicant.email || !/^\S+@\S+\.\S+$/.test(applicant.email)) { res.status(400); throw new Error("Add a valid applicant email before enrollment so the student can receive a secure password setup link."); }
  const branchId = String(req.body?.branchId || "");
  const branch = await pg().branch.findFirst({ where: { tenantId, id: branchId } });
  if (!branch) { res.status(400); throw new Error("Choose a valid program/branch."); }
  const year = Number(req.body?.entryYear || 1);
  if(!Number.isInteger(year)||year<1||year>branch.totalYears) {res.status(400);throw new Error("Choose a valid entry year.");}
  const semester=(year-1)*branch.termsPerYear+1;
  const section = String(req.body?.section || "A").trim().toUpperCase().slice(0, 8) || "A";
  const admissionYear = Number(req.body?.admissionYear || new Date().getFullYear());
  if (!Number.isInteger(admissionYear) || admissionYear < 2000 || admissionYear > 2100) { res.status(400); throw new Error("Choose a valid admission year."); }
  if (branch.termsPerYear < 1) { res.status(400); throw new Error("The selected program term settings do not permit semester 1."); }
  const email = applicant.email.trim().toLowerCase();
  const duplicate = await pg().user.findFirst({ where: { tenantId, email: { equals: email, mode: "insensitive" } }, select: { tenantId: true } });
  if (duplicate?.tenantId) { res.status(409); throw new Error(duplicate.tenantId === tenantId ? "An account already uses this email in this college." : "This email is already registered to another college. Use a different email address."); }
  const prefix = `${String(admissionYear % 100).padStart(2, "0")}${branch.code.toUpperCase().replace(/[^A-Z0-9]/g, "")}`;
  const existing = await pg().student.findMany({ where: { tenantId, branchId, rollNumber: { startsWith: prefix } }, select: { rollNumber: true } });
  const re = new RegExp(`^${prefix}(\\d+)$`);
  const max = existing.reduce((n, row) => { const m = row.rollNumber.match(re); return m ? Math.max(n, Number(m[1])) : n; }, 0);
  const rollNumber = `${prefix}${String(max + 1).padStart(3, "0")}`;
  const resetToken = crypto.randomBytes(32).toString("hex");
  const resetTokenHash = applicationTokenHash(resetToken);
  const randomPassword = crypto.randomBytes(32).toString("base64url");
  const studentId = newId(); const userId = newId();
  const userPassword = await bcrypt.hash(randomPassword, 12);
  const student = await require("../../operations/services/operations").serializable(async (tx) => {
    const current = await tx.admissionEnquiry.findFirst({ where: { tenantId, id: applicant.id } });
    if (current.applicationStatus !== "selected") { res.status(409); throw new Error("Application status changed. Refresh and try again."); }
    const user = await tx.user.create({ data: { id: userId, tenantId, name: applicant.name, email, password: userPassword, role: "student", phone: applicant.phone, resetTokenHash, resetTokenExpires: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
    const created = await tx.student.create({ data: { id: studentId, tenantId, userId: user.id, rollNumber, branchId, year, semester, section, admissionYear, feeCohortYear:year>1 ? admissionYear-year+1 : null, residence: "day_scholar", usesCollegeBus: false, fatherName: applicant.guardianName || null, parentPhone: applicant.parentPhone || (applicant.isParent ? applicant.phone : null) } });
    await tx.admissionEnquiry.update({ where: { tenantId_id: { tenantId, id: applicant.id } }, data: { applicationStatus: "enrolled", status: "admitted", notes: [applicant.notes, `Enrolled as ${rollNumber} (${branch.code}), student ID ${studentId}`].filter(Boolean).join("\n").slice(0, 1000) } });
    return created;
  }, { isolationLevel: "Serializable" });
  const { currentAcademicYear } = require("../../academics/services/academicYear");
  const { ensureFeeAccount } = require("../../finance/controllers/feeController");
  const account = await ensureFeeAccount(tenantId, student.id, await currentAcademicYear(tenantId), req.user.id);
  const resetUrl = tenantUrl(req.tenant, `/reset-password/${resetToken}`);
  const mail = simpleEmail({ heading: "Student account created", lines: [`Hello ${applicant.name},`, `Your student roll number is ${rollNumber}. Set your password using this secure link within 24 hours.`], button: { text: "Set student password", url: resetUrl } });
  let emailSent = false; try { const outcome = await sendEmail({ to: email, subject: "Set up your student portal account", ...mail, event: "password-reset" }); emailSent = outcome?.status === "sent"; } catch { /* Report invitation delivery status below. */ }
  // Never send a student's password-setting link to a parent. Parent messaging
  // requires recorded consent for the selected channel.
  const parentAlert = "consent_required";
  res.status(201).json({ success: true, message: `Student enrolled as ${rollNumber}`, data: { rollNumber, branch: branch.code, studentId: student.id, feeAccountId: account.id, invitationEmail: emailSent ? "sent" : "not_sent", parentAlert } });
});

const listMerit = asyncHandler(async (req, res) => {
  const course = clean(req.query.course, 120);
  const rows = await pg().admissionEnquiry.findMany({
    where: { ...pgScope(req), applicationStatus: { in: ["submitted", "under_review", "shortlisted", "selected", "waitlisted"] }, ...(course ? { course } : {}), entranceScore: { not: null } },
    orderBy: [{ course: "asc" }, { entranceScore: "desc" }, { createdAt: "asc" }], take: 10000,
    select: { id: true, applicationNumber: true, name: true, course: true, entranceScore: true, applicationStatus: true, createdAt: true },
  });
  const ranks = new Map(); const data = rows.map((row) => {
    const key = row.course || "Unspecified"; const prior = ranks.get(key) || { rank: 0, score: null };
    if (prior.score === null || Number(row.entranceScore) < prior.score) prior.rank += 1;
    prior.score = Number(row.entranceScore); ranks.set(key, prior);
    return { ...row, _id: row.id, meritRank: prior.rank, entranceScore: Number(row.entranceScore) };
  });
  res.json({ success: true, message: "Merit list fetched", data });
});

// @route DELETE /api/enquiries/:id   (admin)
const deleteEnquiry = asyncHandler(async (req, res) => {
  let count;
  {
    count = (await pg().admissionEnquiry.deleteMany({ where: { ...pgScope(req), id: req.params.id } })).count;
  }

  if (!count) {res.status(404);throw new Error("Enquiry not found");}
  res.json({ success: true, message: "Enquiry deleted", data: {} });
});

// Spreadsheet formula injection guard: a cell starting with = + - @ would run as a formula in Excel.
const csvCell = (v) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

// @route GET /api/enquiries/export   (admin) CSV of every enquiry
const exportEnquiries = asyncHandler(async (req, res) => {
  const rows =
  await pg().admissionEnquiry.findMany({ where: pgScope(req), orderBy: { createdAt: "desc" }, take: 10000 });

  const head = ["Date", "Name", "Phone", "Email", "Course", "Parent", "Enquiry status", "Application number", "Application status", "Merit score", "Application fee", "Fee status", "Document", "Follow-up", "Last contacted", "Message", "Notes"];
  const lines = rows.map((r) => [new Date(r.createdAt).toISOString().slice(0, 10), r.name, r.phone, r.email, r.course, r.isParent ? "Yes" : "No", r.status, r.applicationNumber, r.applicationStatus, r.entranceScore, r.applicationFeeAmount, r.applicationFeeStatus, r.applicationDocument?.fileName, r.followUpAt?.toISOString?.().slice(0, 10), r.lastContactAt?.toISOString?.().slice(0, 10), r.message, r.notes].map(csvCell).join(","));
  res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="admission-enquiries.csv"' });
  res.send(`\uFEFF${head.join(",")}\n${lines.join("\n")}`);
});

module.exports = { createEnquiry, createApplication, applicationPaymentStatus, createApplicationPaymentOrder, verifyApplicationPayment, listEnquiries, listMerit, updateEnquiry, enrollApplication, deleteEnquiry, exportEnquiries, csvCell, normalizePhone };
