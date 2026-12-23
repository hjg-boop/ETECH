const { createHash, randomBytes } = require("node:crypto");
const { createLimiter } = require("../../../middleware/rateLimit");
const express = require("express");
const asyncHandler = require("express-async-handler");
const PDFDocument = require("pdfkit");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { staffAccess, staffRoles } = require("../../../middleware/staffAccess");
const { fail, reply, serializable } = require("../../operations/services/operations");
const { field, day, today, instant, page, pageData, record } = require("../../operations/services/campusWorkflow");
const { money } = require("../services/governanceRules");
const { renderToBuffer } = require("../../../utils/pdfHelpers");

const router = express.Router();
const hr = staffAccess("hr_manager");
const admin = authorize("admin");
const employee = authorize(...staffRoles);
const handle = (fn) => asyncHandler(async (req, res) => fn(req, res, req.user.tenantId));
const newest = [{ createdAt: "desc" }, { id: "desc" }];
const requisition = { select: { id: true, title: true, department: { select: { name: true } } } };
const checklist = ["identityVerified", "appointmentSigned", "orientationCompleted"];

const applicationLimiter = createLimiter({ windowMs: 15 * 60 * 1000, max: 30 });
const tokenHash = (token) => createHash("sha256").update(token).digest("hex");

async function publishedRequisition(db, req) {
  const { requisitionId, token } = req.body || {};
  if (!req.tenant || typeof requisitionId !== "string" || !/^[a-f0-9]{24}$/.test(requisitionId) ||
    typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw fail(404, "Application link is unavailable");
  const row = await db.governanceRecord.findFirst({
    where: { tenantId: String(req.tenant._id), id: requisitionId, kind: "recruitment", state: "approved" },
    select: { id: true, title: true, tenantId: true, payload: true, department: { select: { name: true } } },
  });
  if (!row || row.payload.applicationTokenHash !== tokenHash(token)) throw fail(404, "Application link is unavailable");
  return row;
}

router.post("/public/preview", applicationLimiter, asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { title, department } = await publishedRequisition(prisma, req);
  reply(res, "Application available", { title, department: department?.name, college: req.tenant.name });
}));

router.post("/public/apply", applicationLimiter, asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store");
  const fields = candidateFields(req.body || {});
  await serializable(async (tx) => {
    const opening = await publishedRequisition(tx, req);
    await tx.hiringCandidate.createMany({ data: [{
      id: newId(), tenantId: opening.tenantId, requisitionId: opening.id, ...fields,
    }], skipDuplicates: true });
  });
  reply(res, "Your application was received. The college will contact you if it proceeds.", {}, 202);
}));

function candidateFields({ name, email, phone, notes }) {
  const address = field(email, "candidate email", 254).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(address)) throw fail(400, "Enter a valid candidate email");
  return { email: address, name: field(name, "candidate name", 120), phone: field(phone, "phone", 32, false),
    applicationNotes: field(notes, "application notes", 2000) };
}

router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Hiring is unavailable in support mode"));
  next();
});

async function find(db, tenantId, id) {
  const row = await db.hiringCandidate.findFirst({ where: { tenantId, id }, include: { requisition: true } });
  if (!row || row.requisition.kind !== "recruitment") throw fail(404, "Candidate not found");
  return row;
}

function unique(error) {
  if (error.code === "P2002") throw fail(409, "This email or employee is already linked to a candidate record");
  throw error;
}

router.get("/requisitions", hr, handle(async (req, res, tenantId) => {
  const rows = await prisma.governanceRecord.findMany({ where: { tenantId, kind: "recruitment", state: "approved" },
    include: { department: { select: { name: true } }, _count: { select: { hiringCandidates: true } } }, orderBy: newest, ...page(req) });
  reply(res, "Approved recruiting requisitions", pageData(rows));
}));

router.put("/requisitions/:id/application-link", hr, handle(async (req, res, tenantId) => {
  const { enabled } = req.body || {};
  if (typeof enabled !== "boolean") throw fail(400, "Choose whether applicants can use the link");
  const token = enabled ? randomBytes(32).toString("hex") : null;
  const info = await serializable(async (tx) => {
    const opening = await tx.governanceRecord.findFirst({ where: { id: req.params.id, tenantId, kind: "recruitment", state: "approved" } });
    if (!opening) throw fail(404, "Approved recruiting requisition not found");
    const { applicationTokenHash, ...payload } = opening.payload;
    if (token) payload.applicationTokenHash = tokenHash(token);
    await tx.governanceRecord.update({ where: { id: opening.id }, data: { payload } });
    const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { slug: true } });
    await record(tx, req, "GovernanceRecord", opening.id, enabled ? "Issued application link" : "Revoked application link");
    return { token, tenant: tenant.slug };
  });
  reply(res, enabled ? "Application link issued" : "Application link revoked", info);
}));

router.get("/requisitions/:id/candidates", hr, handle(async (req, res, tenantId) => {
  const rows = await prisma.hiringCandidate.findMany({ where: { tenantId, requisitionId: req.params.id }, orderBy: newest, ...page(req) });
  reply(res, "Candidates", pageData(rows));
}));

router.post("/requisitions/:id/candidates", hr, handle(async (req, res, tenantId) => {
  const fields = candidateFields(req.body || {});
  const created = await serializable(async (tx) => {
    const approved = await tx.governanceRecord.findFirst({
      where: { tenantId, id: req.params.id, kind: "recruitment", state: "approved" }, select: { id: true },
    });
    if (!approved) throw fail(404, "Approved hiring requisition not found");
    const row = await tx.hiringCandidate.create({ data: {
      id: newId(), tenantId, requisitionId: approved.id, ...fields,
    } });
    await record(tx, req, "HiringCandidate", row.id, "Logged candidate application");
    return row;
  }).catch(unique);
  reply(res, "Candidate application recorded", created, 201);
}));

router.patch("/candidates/:id", hr, handle(async (req, res, tenantId) => {
  const { action, note, date, location, salary, terms } = req.body || {};
  const transitions = {
    interview: ["applied", "interviewing"], offer: ["interviewing"], reject: ["applied", "interviewing"],
    accept: ["offered"], decline: ["offered"],
  };
  if (!Object.hasOwn(transitions, action)) throw fail(400, "Choose a valid recruitment action");
  await serializable(async (tx) => {
    const row = await find(tx, tenantId, req.params.id);
    if (row.requisition.state !== "approved" || !transitions[action].includes(row.state)) {
      throw fail(409, "This recruitment action is unavailable");
    }
    let data;
    if (action === "interview") {
      const interviewAt = instant(date, "interview time");
      if (interviewAt <= new Date()) throw fail(400, "Choose a future interview time");
      data = { state: "interviewing", interviewAt,
        interviewLocation: field(location, "interview location", 300), interviewNotes: field(note, "interview notes", 1000, false) };
    } else if (action === "offer") {
      const taken = await tx.hiringCandidate.count({ where: {
        tenantId, requisitionId: row.requisitionId, state: { in: ["offered", "accepted", "hired"] },
      } });
      if (taken >= row.requisition.payload.openings) throw fail(409, "All approved openings already have offers or hires");
      const offerSalary = money(salary, "monthly gross salary");
      const joiningDay = day(date, "joining day");
      if (!offerSalary.greaterThan(0) || joiningDay < today()) throw fail(400, "Enter a positive salary and a current or future joining date");
      data = { state: "offered", offerSalary, joiningDay, offerTerms: field(terms, "offer terms", 2000),
        interviewNotes: field(note, "interview outcome", 1000) };
    } else {
      data = { state: { reject: "rejected", accept: "accepted", decline: "declined" }[action],
        offerResponseNote: field(note, "decision or response reference", 1000) };
    }
    await tx.hiringCandidate.update({ where: { id: row.id }, data });
    await record(tx, req, "HiringCandidate", row.id, `Hiring: ${action}`);
  });
  reply(res, "Candidate updated", {});
}));

router.get("/candidates/:id/employee", admin, handle(async (req, res, tenantId) => {
  const row = await find(prisma, tenantId, req.params.id);
  if (row.state !== "accepted") throw fail(409, "An accepted offer is required");
  const account = await prisma.user.findFirst({ where: { tenantId, email: row.email, role: { in: staffRoles }, status: "active" },
    select: { id: true, name: true, email: true, role: true } });
  reply(res, "Matching employee account", account);
}));

router.post("/candidates/:id/hire", admin, handle(async (req, res, tenantId) => {
  const { employeeId } = req.body || {};
  if (typeof employeeId !== "string") throw fail(400, "Confirm the matching employee account");
  await serializable(async (tx) => {
    const row = await find(tx, tenantId, req.params.id);
    if (row.state !== "accepted" || row.requisition.state !== "approved") throw fail(409, "An accepted offer is required");
    const user = await tx.user.findFirst({
      where: { tenantId, id: employeeId, email: row.email, status: "active", role: { in: staffRoles } },
      select: { id: true, role: true, departmentId: true, faculty: { select: { departmentId: true } } },
    });
    if (!user) throw fail(404, "Active employee with the candidate email not found");
    const existingDepartment = user.faculty?.departmentId || user.departmentId;
    if (existingDepartment && existingDepartment !== row.requisition.departmentId) {
      throw fail(409, "The existing employee department differs from the approved requisition");
    }
    if (user.role === "staff" && !user.departmentId && row.requisition.departmentId) {
      await tx.user.update({ where: { id: user.id }, data: { departmentId: row.requisition.departmentId } });
    }
    await tx.hiringCandidate.update({ where: { id: row.id }, data: { employeeId: user.id, state: "hired", onboarding: {} } });
    await record(tx, req, "HiringCandidate", row.id, "Linked employee and started onboarding");
  }).catch(unique);
  reply(res, "Employee linked. Onboarding started.", {});
}));

router.patch("/candidates/:id/onboarding", hr, handle(async (req, res, tenantId) => {
  const { key, note } = req.body || {};
  if (!checklist.includes(key)) throw fail(400, "Choose an onboarding requirement");
  const proof = field(note, "verification note", 500);
  await serializable(async (tx) => {
    const row = await find(tx, tenantId, req.params.id);
    if (row.state !== "hired" || row.employeeId === req.user.id) throw fail(403, "An independent manager must verify onboarding");
    if (row.onboarding?.[key]) throw fail(409, "This item has already been verified");
    const onboarding = { ...row.onboarding, [key]: { note: proof, verifiedAt: new Date().toISOString() } };
    await tx.hiringCandidate.update({ where: { id: row.id }, data: { onboarding } });
    await record(tx, req, "HiringCandidate", row.id, `Verified onboarding: ${key}`);
  });
  reply(res, "Onboarding requirement verified", {});
}));

router.get("/mine", employee, handle(async (req, res, tenantId) => {
  const row = await prisma.hiringCandidate.findFirst({ where: { tenantId, employeeId: req.user.id, state: "hired" }, select: {
    id: true, name: true, joiningDay: true, requisition, onboarding: true,
  } });
  const verified = row ? checklist.filter((key) => Object.hasOwn(row.onboarding || {}, key)) : [];
  reply(res, "My onboarding", row && { ...row, onboarding: undefined, verified, complete: verified.length === checklist.length });
}));

router.get("/candidates/:id/:kind.pdf", (req, res, next) => {
  if (req.params.kind === "appointment") return employeeOrManager(req, res, next);
  return hr(req, res, next);
}, handle(async (req, res, tenantId) => {
  const kind = req.params.kind;
  if (!["offer", "appointment"].includes(kind)) throw fail(404, "Document not found");
  const row = await find(prisma, tenantId, req.params.id);
  if (kind === "appointment" && req.user.role !== "admin" && row.employeeId !== req.user.id) throw fail(404, "Document not found");
  if (kind === "offer" && !["offered", "accepted", "hired"].includes(row.state)) throw fail(409, "An active offer is required");
  if (kind === "appointment" && row.state !== "hired") throw fail(409, "An appointed employee is required");
  const doc = new PDFDocument({ size: "A4", margin: 48 });
  doc.fontSize(19).text(req.tenant.name || "College").moveDown().fontSize(16)
    .text(kind === "offer" ? "Employment Offer" : "Appointment Letter");
  doc.moveDown().fontSize(11).text(row.name).text(row.requisition.title)
    .text(`Joining day: ${row.joiningDay.toISOString().slice(0, 10)}`)
    .text(`Monthly gross salary: INR ${row.offerSalary.toFixed(2)}`)
    .moveDown().text(row.offerTerms).moveDown().text(`Recruitment reference: ${row.id}`);
  res.type("application/pdf").attachment(`${kind}-${row.id}.pdf`).send(await renderToBuffer(doc));
}));

function employeeOrManager(req, res, next) {
  return req.user.role === "admin" ? next() : employee(req, res, next);
}

module.exports = router;
