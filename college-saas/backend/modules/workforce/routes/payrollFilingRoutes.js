const express = require("express");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { staffAccess } = require("../../../middleware/staffAccess");
const { fail, reply, serializable } = require("../../operations/services/operations");
const { day, field, today, page, pageData, record } = require("../../operations/services/campusWorkflow");

const { singleSpreadsheetUpload } = require("../../../middleware/uploadMiddleware");
const { createTemplate, renderMonthlyEcr } = require("../services/epfMonthlyEcr");

const router = express.Router();
const schemes = ["epf", "esi", "pt", "tds"];
const handler = (callback) => asyncHandler((req, res) => callback(req, res, req.user.tenantId));
const omit = { snapshot: true };
router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Payroll filings are unavailable in support mode"));
  next();
}, staffAccess("hr_manager"));

router.get("/", handler(async (req, res, tenantId) => {
  const rows = await prisma.payrollFiling.findMany({ where: { tenantId }, omit,
    orderBy: [{ period: "desc" }, { scheme: "asc" }], ...page(req) });
  reply(res, "Payroll filing register", pageData(rows));
}));

router.post("/", handler(async (req, res, tenantId) => {
  const { scheme, period, dueOn, deductionLabels } = req.body || {};
  if (!schemes.includes(scheme) || typeof period !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
    throw fail(400, "Choose a filing scheme and payroll month");
  }
  const dueDate = day(dueOn, "filing due date");
  if (!Array.isArray(deductionLabels) || !deductionLabels.length || deductionLabels.length > 12) {
    throw fail(400, "Enter one to twelve payroll deduction labels");
  }
  const labels = new Set(deductionLabels.map((value) => field(value, "payroll deduction label", 80).toLowerCase()));
  const id = await serializable(async (tx) => {
    const slips = await tx.facultyPayslip.findMany({ where: { tenantId, month: period, publishedAt: { not: null } },
      select: { id: true, employeeName: true, employeeCode: true, basic: true, allowances: true, calculation: true },
      orderBy: [{ employeeName: "asc" }, { id: "asc" }],
    });
    const rows = slips.flatMap((slip) => (slip.calculation?.statutory || [])
      .filter(({ label }) => labels.has(label.toLowerCase()))
      .map(({ label, amount, reference }) => ({ slipId: slip.id, employeeName: slip.employeeName, employeeCode: slip.employeeCode,
        gross: slip.basic.plus(slip.allowances).toFixed(2), label, amount, reference })));
    const foundLabels = new Set(rows.map(({ label }) => label.toLowerCase()));
    if (foundLabels.size !== labels.size) throw fail(409, "One or more labels have no matching published payslip deductions");
    const row = await tx.payrollFiling.upsert({
      where: { tenantId_scheme_period: { tenantId, scheme, period } },
      create: { id: newId(), tenantId, scheme, period, dueOn: dueDate, preparedById: req.user.id, snapshot: rows },
      update: {},
      select: { id: true, state: true },
    });
    if (row.state !== "prepared") throw fail(409, "An accepted return is already recorded for this period");
    await tx.payrollFiling.update({ where: { id: row.id },
      data: { dueOn: dueDate, preparedById: req.user.id, preparedAt: new Date(), snapshot: rows } });
    await record(tx, req, "PayrollFiling", row.id, "Prepared payroll reconciliation packet");
    return row.id;
  });
  reply(res, "Payroll reconciliation packet prepared", { id });
}));

router.patch("/:id/acceptance", authorize("admin"), handler(async (req, res, tenantId) => {
  const reference = field(req.body?.reference, "official acceptance reference", 150);
  const acceptedOn = day(req.body?.acceptedOn, "acceptance date");
  const version = field(req.body?.version, "packet version", 40);
  if (acceptedOn > today()) throw fail(400, "Enter a current or past acceptance date");
  await serializable(async (tx) => {
    const row = await tx.payrollFiling.findFirst({ where: { id: req.params.id, tenantId }, select: { id: true, state: true, preparedAt: true } });
    if (!row) throw fail(404, "Filing packet not found");
    if (row.state !== "prepared" || row.preparedAt.toISOString() !== version) throw fail(409, "Refresh and review the latest prepared packet");
    await tx.payrollFiling.update({ where: { id: row.id }, data: {
      state: "accepted", acceptanceReference: reference, acceptedOn, recordedById: req.user.id,
    } });
    await record(tx, req, "PayrollFiling", row.id, "Recorded external portal acceptance");
  });
  reply(res, "Filing acceptance recorded", {});
}));

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[\s]*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

router.get("/:id/reconciliation.csv", handler(async (req, res, tenantId) => {
  const row = await prisma.payrollFiling.findFirst({ where: { id: req.params.id, tenantId } });
  if (!row) throw fail(404, "Filing packet not found");
  const headings = ["Payslip ID", "Employee", "Employee code", "Gross INR", "Deduction", "Employee amount INR", "Payroll reference"];
  const lines = row.snapshot.map((item) => [item.slipId, item.employeeName, item.employeeCode, item.gross, item.label, item.amount, item.reference]);
  res.attachment(`payroll-reconciliation-${row.scheme}-${row.period}.csv`)
    .type("text/csv").send([headings, ...lines].map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n");
}));

async function epfPacket(req, tenantId) {
  const row = await prisma.payrollFiling.findFirst({ where: { id: req.params.id, tenantId, scheme: "epf" } });
  if (!row) throw fail(404, "EPF filing packet not found");
  return row;
}

router.get("/:id/ecr-template.xlsx", handler(async (req, res, tenantId) => {
  const row = await epfPacket(req, tenantId);
  res.attachment(`epf-monthly-${row.period}.xlsx`).send(createTemplate(row));
}));

router.post("/:id/ecr-file", singleSpreadsheetUpload("file"), handler(async (req, res, tenantId) => {
  const row = await epfPacket(req, tenantId);
  if (!req.file || !/\.xlsx$/i.test(req.file.originalname)) throw fail(400, "Choose the completed .xlsx template");
  if (row.preparedAt.toISOString() !== req.body?.version || row.state !== "prepared") {
    throw fail(409, "Download a new template for the current prepared packet");
  }
  const output = renderMonthlyEcr(req.file.buffer, row);
  await serializable(async (tx) => {
    const live = await tx.payrollFiling.findFirst({ where: { id: row.id, tenantId, state: "prepared", preparedAt: row.preparedAt }, select: { id: true } });
    if (!live) throw fail(409, "The payroll packet changed while generating the file");
    await record(tx, req, "PayrollFiling", row.id, "Generated EPF monthly ECR text");
  });
  res.attachment(`epf-monthly-${row.period}.txt`).type("text/plain").send(output);
}));

module.exports = router;
