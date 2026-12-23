const express = require("express");
const asyncHandler = require("express-async-handler");
const PDFDocument = require("pdfkit");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { staffAccess, staffRoles } = require("../../../middleware/staffAccess");
const { leadershipAccess } = require("../services/leadershipAccess");
const { fail, reply, serializable } = require("../../operations/services/operations");
const { field, day, today, page, pageData, record } = require("../../operations/services/campusWorkflow");
const { money } = require("../services/governanceRules");
const { renderToBuffer } = require("../../../utils/pdfHelpers");

const router = express.Router();
const hr = staffAccess("hr_manager");
const employee = authorize(...staffRoles);
const admin = authorize("admin");
const handle = (fn) => asyncHandler(async (req, res) => fn(req, res, req.user.tenantId));
const recent = [{ createdAt: "desc" }, { id: "desc" }];
const components = {
  outstandingSalary: "Outstanding salary", leaveEncashment: "Approved leave encashment",
  reimbursement: "Approved reimbursement", gratuity: "Gratuity", otherPayable: "Other approved payables",
  noticeDeduction: "Notice deduction", otherDeduction: "Other approved deductions",
};
const credits = ["outstandingSalary", "leaveEncashment", "reimbursement", "gratuity", "otherPayable"];
const employeeView = { preparedById: true, reviewedById: true, version: true };
router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Employee exits are unavailable in support mode"));
  next();
});

async function audit(db, req, id, action) {
  return record(db, req, "EmploymentExit", id, action);
}

async function find(db, tenantId, id) {
  const row = await db.employmentExit.findFirst({ where: { tenantId, id } });
  if (!row) throw fail(404, "Exit record not found");
  return row;
}

function fromState(row, allowed) {
  if (!allowed.includes(row.state)) throw fail(409, "This action is unavailable in the current exit state");
}

function noSelfReview(req, row) {
  if (row.userId === req.user.id) throw fail(403, "Another authorized user must handle your exit");
}

async function noAssignedAssets(db, row) {
  if (await db.campusAsset.findFirst({ where: { tenantId: row.tenantId, holderId: row.userId, retiredAt: null }, select: { id: true } })) {
    throw fail(409, "Return assigned assets before clearance or closure");
  }
}

async function save(db, row, values) {
  return db.employmentExit.update({ where: { id: row.id }, data: values });
}

async function create(req, tenantId, target, kind) {
  const reason = field(req.body?.reason, "reason for the exit", 1000);
  const lastWorkingDay = day(req.body?.lastWorkingDay, "last working day");
  if (lastWorkingDay < today()) throw fail(400, "Choose today or a future last working day");
  return serializable(async (db) => {
    const user = typeof target === "string" && await db.user.findFirst({
      where: { tenantId, id: target, role: { in: staffRoles }, status: "active" },
      select: { id: true, name: true },
    });
    if (!user) throw fail(404, "Active employee not found");
    const row = await db.employmentExit.create({ data: {
      id: newId(), tenantId, userId: user.id, employeeName: user.name, kind, reason, lastWorkingDay,
    } });
    await audit(db, req, row.id, `Submitted ${kind} exit`);
    return row;
  }).catch((error) => {
    if (error.code === "P2002") throw fail(409, "This employee already has an active exit");
    throw error;
  });
}

router.get("/mine", employee, handle(async (req, res, tenantId) => {
  const rows = await prisma.employmentExit.findMany({ where: { tenantId, userId: req.user.id }, omit: employeeView,
    orderBy: recent, ...page(req) });
  const visible = rows.map(({ components: amounts, net, decisionNote, ...row }) => ({
    ...row,
    decisionNote: ["draft", "returned"].includes(row.state) ? null : decisionNote,
    net: row.state === "closed" ? net : null,
    components: row.state === "closed" ? Object.fromEntries(Object.keys(components).map((key) => [key, amounts[key]])) : null,
  }));
  reply(res, "My employment exits", pageData(visible));
}));

router.post("/mine", employee, handle(async (req, res, tenantId) => {
  const row = await create(req, tenantId, req.user.id, "resignation");
  reply(res, "Resignation submitted", row, 201);
}));

router.post("/mine/:id/withdraw", employee, handle(async (req, res, tenantId) => {
  await prisma.$transaction(async (db) => {
    const { count } = await db.employmentExit.updateMany({
      where: { tenantId, id: req.params.id, userId: req.user.id, kind: "resignation", state: "submitted" },
      data: { state: "withdrawn" },
    });
    if (!count) throw fail(409, "Only a submitted resignation can be withdrawn");
    await audit(db, req, req.params.id, "Withdrew resignation");
  });
  reply(res, "Resignation withdrawn", {});
}));

router.get("/employees", hr, handle(async (req, res, tenantId) => {
  const search = field(req.query.search, "employee name", 100, false);
  const rows = await prisma.user.findMany({ where: {
    tenantId, id: { not: req.user.id }, status: "active", role: { in: staffRoles },
    ...(search && { name: { contains: search, mode: "insensitive" } }),
  }, select: { id: true, name: true, email: true }, orderBy: [{ name: "asc" }, { id: "asc" }], ...page(req) });
  reply(res, "Active employees", pageData(rows));
}));

router.get("/", hr, handle(async (req, res, tenantId) => {
  const rows = await prisma.employmentExit.findMany({
    where: { tenantId, userId: { not: req.user.id } }, orderBy: recent, ...page(req),
  });
  reply(res, "Employment exits", pageData(rows));
}));

router.post("/", hr, handle(async (req, res, tenantId) => {
  const { userId, kind } = req.body || {};
  if (!["retirement", "contract_end"].includes(kind)) throw fail(400, "Choose retirement or contract end");
  if (userId === req.user.id) throw fail(403, "Another authorized user must handle your exit");
  const row = await create(req, tenantId, userId, kind);
  reply(res, "Employment exit submitted", row, 201);
}));

router.patch("/:id/clearance", hr, handle(async (req, res, tenantId) => {
  const { action, note } = req.body || {};
  if (!["accept", "decline", "clear"].includes(action)) throw fail(400, "Choose an exit decision");
  const reason = field(note, "decision note", 1000);
  await serializable(async (db) => {
    const row = await find(db, tenantId, req.params.id);
    noSelfReview(req, row);
    if (action === "clear") {
      fromState(row, ["accepted"]);
      await noAssignedAssets(db, row);
      await save(db, row, { state: "cleared", clearanceNote: reason });
    } else {
      fromState(row, ["submitted"]);
      await save(db, row, { state: action === "accept" ? "accepted" : "declined", decisionNote: reason });
    }
    await audit(db, req, row.id, `Exit clearance: ${action}`);
  });
  reply(res, "Exit decision saved", {});
}));

function gratuityFor(input) {
  if (input == null) return null;
  if (typeof input !== "object" || Array.isArray(input)) throw fail(400, "Enter the reviewed gratuity basis");
  const wages = money(input.wages, "eligible monthly wages");
  const years = money(input.years, "credited years of service");
  const cap = money(input.cap, "reviewed gratuity ceiling");
  if (wages.isZero() || years.isZero() || years.greaterThan(80) || cap.isZero()) {
    throw fail(400, "Enter positive approved wages, credited service of up to 80 years, and the applicable ceiling");
  }
  const calculated = wages.times(15).times(years).div(26).toDecimalPlaces(2);
  return { wages: wages.toFixed(2), years: years.toFixed(2), cap: cap.toFixed(2),
    amount: (calculated.greaterThan(cap) ? cap : calculated).toFixed(2),
    reference: field(input.reference, "gratuity eligibility and calculation reference", 200) };
}

router.put("/:id/settlement", hr, handle(async (req, res, tenantId) => {
  const fields = req.body?.components || {};
  const gratuity = gratuityFor(req.body?.gratuity);
  const values = {};
  let net = money("0", "net");
  for (const [key, label] of Object.entries(components)) {
    const value = money(key === "gratuity" ? gratuity?.amount ?? "0" : fields[key] ?? "0", label);
    values[key] = value.toFixed(2);
    net = credits.includes(key) ? net.plus(value) : net.minus(value);
  }
  if (net.abs().greaterThan("9999999999.99")) throw fail(400, "Net settlement exceeds the supported limit");
  const note = field(req.body?.note, "settlement preparation note", 1000);
  await serializable(async (db) => {
    const row = await find(db, tenantId, req.params.id);
    noSelfReview(req, row);
    fromState(row, ["cleared", "draft", "returned"]);
    await noAssignedAssets(db, row);
    await save(db, row, { state: "draft", net, components: { ...values, preparationNote: note, ...(gratuity && { gratuityBasis: gratuity }) },
      preparedById: req.user.id, reviewedById: null, version: newId(), decisionNote: null });
    await audit(db, req, row.id, "Prepared settlement");
  });
  reply(res, "Settlement draft saved", {});
}));

async function verifyReviewer(req) {
  if (req.params.workspace === "admin" && req.user.role === "admin") return;
  if (!(await leadershipAccess(req)).includes("settlements")) throw fail(403, "Settlement approval permission is required");
}

router.get("/review/:workspace", handle(async (req, res, tenantId) => {
  await verifyReviewer(req);
  const rows = await prisma.employmentExit.findMany({
    where: { tenantId, state: "draft", userId: { not: req.user.id }, preparedById: { not: req.user.id } },
    orderBy: recent, ...page(req),
  });
  reply(res, "Pending settlements", pageData(rows));
}));

router.patch("/review/:workspace/:id", handle(async (req, res, tenantId) => {
  await verifyReviewer(req);
  const { decision, version, note } = req.body || {};
  if (!["approved", "returned"].includes(decision) || typeof version !== "string") throw fail(400, "Choose a draft and decision");
  const reason = field(note, "approval or return note", 1000);
  await serializable(async (db) => {
    const row = await find(db, tenantId, req.params.id);
    noSelfReview(req, row);
    if (row.preparedById === req.user.id) throw fail(403, "A different reviewer must approve this settlement");
    fromState(row, ["draft"]);
    if (row.version !== version) throw fail(409, "This draft changed. Refresh and review it again.");
    await save(db, row, { state: decision, reviewedById: req.user.id, decisionNote: reason });
    await audit(db, req, row.id, `Settlement ${decision}`);
  });
  reply(res, "Settlement review saved", {});
}));

router.post("/:id/close", admin, handle(async (req, res, tenantId) => {
  const { confirmed, amount, paymentReference } = req.body || {};
  if (confirmed !== true) throw fail(400, "Confirm the settlement transfer or zero balance");
  const paid = money(amount, "confirmed settlement amount");
  await serializable(async (db) => {
    const row = await find(db, tenantId, req.params.id);
    noSelfReview(req, row);
    fromState(row, ["approved"]);
    if (row.lastWorkingDay > today()) throw fail(409, "The last working day has not arrived");
    await noAssignedAssets(db, row);
    if (!paid.equals(row.net.abs())) throw fail(409, "Confirmed amount must match the approved settlement");
    const reference = field(paymentReference, "transfer or collection reference", 120, !row.net.isZero());
    await save(db, row, { state: "closed", closedAt: new Date(), paymentReference: reference });
    await audit(db, req, row.id, row.net.isZero() ? "Closed zero-balance settlement" :
      row.net.isNegative() ? "Recorded confirmed settlement recovery" : "Recorded confirmed settlement payment");
  });
  reply(res, "Settlement closed", {});
}));

router.post("/:id/deactivate", admin, handle(async (req, res, tenantId) => {
  if (req.body?.confirmed !== true) throw fail(400, "Confirm deactivation");
  await serializable(async (db) => {
    const row = await find(db, tenantId, req.params.id);
    noSelfReview(req, row);
    fromState(row, ["closed"]);
    if (row.accessRevokedAt) throw fail(409, "Access for this exit has already been revoked");
    await noAssignedAssets(db, row);
    if (await db.employmentExit.findFirst({ where: {
      tenantId, userId: row.userId, id: { not: row.id }, createdAt: { gt: row.createdAt },
    }, select: { id: true } })) throw fail(409, "This exit has been superseded");
    await db.user.updateMany({ where: { tenantId, id: row.userId, role: { in: staffRoles } }, data: { status: "inactive" } });
    await save(db, row, { accessRevokedAt: new Date() });
    await audit(db, req, row.id, "Deactivated employee after settlement");
  });
  reply(res, "Employee access deactivated", {});
}));

router.get("/:id/statement.pdf", (req, res, next) => {
  if (staffRoles.includes(req.user.role)) return next();
  return admin(req, res, next);
}, handle(async (req, res, tenantId) => {
  const row = await find(prisma, tenantId, req.params.id);
  if (req.user.role !== "admin" && row.userId !== req.user.id) throw fail(404, "Exit record not found");
  fromState(row, ["closed"]);
  const doc = new PDFDocument({ size: "A4", margin: 48 });
  doc.fontSize(19).text(req.tenant.name || "College").moveDown().fontSize(16).text("Final Settlement Statement");
  doc.moveDown().fontSize(11).text(row.employeeName).text(`Last working day: ${row.lastWorkingDay.toISOString().slice(0, 10)}`);
  doc.text(`Settlement reference: ${row.id}`).moveDown();
  for (const [key, label] of Object.entries(components)) doc.text(`${label}: INR ${row.components[key] ?? "0.00"}`);
  doc.moveDown().text(`Net settlement: INR ${row.net.toFixed(2)}`);
  if (row.paymentReference) doc.text(`Transfer or collection reference: ${row.paymentReference}`);
  res.type("application/pdf").attachment(`settlement-${row.id}.pdf`).send(await renderToBuffer(doc));
}));

module.exports = router;
