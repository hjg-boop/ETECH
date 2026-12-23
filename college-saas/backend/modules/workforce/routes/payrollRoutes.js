const express = require("express");
const asyncHandler = require("express-async-handler");
const PDFDocument = require("pdfkit");
const { Prisma } = require("@prisma/client");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { fail, tenantOf, reply, serializable } = require("../../operations/services/operations");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { leadershipAccess } = require("../services/leadershipAccess");
const { staffAccess } = require("../../../middleware/staffAccess");
const { renderToBuffer } = require("../../../utils/pdfHelpers");

const { field } = require("../../operations/services/campusWorkflow");
const { statutoryItems, ruleBook, proration, calculate } = require("../services/payrollCalculation");

const router = express.Router();
const preparePayroll = staffAccess("hr_manager");
router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Payroll is unavailable in support mode"));
  next();
});

function monthOf(value) {
  if (typeof value !== "string" || !/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/.test(value)) {
    throw fail(400, "Choose a month in YYYY-MM format");
  }
  return value;
}

function amount(value) {
  if (typeof value !== "string" || !/^\d{1,10}(\.\d{1,2})?$/.test(value)) throw fail(400, "Enter a non-negative INR amount with up to two decimal places");
  return new Prisma.Decimal(value);
}

const payrollKind = (req) => req.query.employee === "staff" ? { staffUserId: { not: null } } : { facultyId: { not: null } };
const ownPayroll = (req) => ({ OR: [{ staffUserId: req.user.id }, { faculty: { userId: req.user.id } }] });

function record(tx, req, row, action, entityType = "FacultyPayslip") {
  return tx.auditLog.create({ data: {
    id: newId(), tenantId: row.tenantId, userId: req.user.id, userName: req.user.name, role: req.user.role,
    action, module: "payroll", entityType, entityId: row.id,
  } });
}

router.get("/", authorize("admin"), asyncHandler(async (req, res) => {
  const month = monthOf(req.query.month);
  const rows = await prisma.facultyPayslip.findMany({ where: { tenantId: tenantOf(req), month, ...payrollKind(req) }, orderBy: { employeeName: "asc" } });
  reply(res, "Payroll records", rows);
}));

router.get("/drafts", preparePayroll, asyncHandler(async (req, res) => {
  const rows = await prisma.facultyPayslip.findMany({
    where: { tenantId: tenantOf(req), month: monthOf(req.query.month), publishedAt: null, ...payrollKind(req) },
    orderBy: { employeeName: "asc" },
  });
  reply(res, "Draft payslips", rows);
}));

router.get("/faculty-options", preparePayroll, asyncHandler(async (req, res) => {
  const rows = await prisma.faculty.findMany({
    where: { tenantId: tenantOf(req) },
    select: { id: true, employeeId: true, user: { select: { name: true } } },
    orderBy: { employeeId: "asc" },
  });
  reply(res, "Faculty options", rows.map((faculty) => ({ ...faculty, _id: faculty.id })));
}));

router.get("/staff-options", preparePayroll, asyncHandler(async (req, res) => {
  const rows = await prisma.user.findMany({
    where: { tenantId: tenantOf(req), role: "staff", status: "active" },
    select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  reply(res, "Staff options", rows.map((user) => ({ _id: user.id, user })));
}));

function salaryAmounts(values) {
  const [basic, allowances, deductions] = values.map(amount);
  const gross = basic.plus(allowances);
  if (gross.greaterThan("9999999999.99") || deductions.greaterThan(gross)) throw fail(400, "Check gross pay and deductions");
  return { basic, allowances, deductions, netPay: gross.minus(deductions) };
}

router.put("/staff-structure/:userId", preparePayroll, asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const userId = req.params.userId;
  const input = req.body || {};
  const { netPay, ...values } = salaryAmounts([input.basic, input.allowances, input.deductions]);
  const structure = await serializable(async (tx) => {
    if (!await tx.user.findFirst({ where: { tenantId, id: userId, role: "staff", status: "active" }, select: { id: true } })) {
      throw fail(404, "Active non-teaching employee not found");
    }
    const key = { tenantId, userId };
    const saved = await tx.staffSalaryStructure.upsert({ where: { tenantId_userId: key },
      create: { id: newId(), ...key, ...values }, update: values });
    await record(tx, req, saved, "Saved non-teaching salary structure", "StaffSalaryStructure");
    return saved;
  });
  reply(res, "Salary structure saved", { ...structure, netPay });
}));

router.get("/staff-structure/:userId", preparePayroll, asyncHandler(async (req, res) => {
  const row = await prisma.staffSalaryStructure.findUnique({
    where: { tenantId_userId: { tenantId: tenantOf(req), userId: req.params.userId } },
  });
  reply(res, "Salary structure", row);
}));

router.put("/staff-structure/:userId/statutory-rules", authorize("admin"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const userId = req.params.userId;
  const statutoryRules = ruleBook(req.body?.rules, amount, monthOf);
  const saved = await prisma.$transaction(async (tx) => {
    const [updated] = await tx.staffSalaryStructure.updateManyAndReturn({ where: { tenantId, userId }, data: { statutoryRules } });
    if (!updated) throw fail(404, "Salary structure not found");
    await record(tx, req, updated, "Updated effective-dated deduction rules", "StaffSalaryStructure");
    return updated;
  });
  reply(res, "Effective-dated deduction rules saved", saved);
}));

router.get("/overtime/:userId", preparePayroll, asyncHandler(async (req, res) => {
  const key = { tenantId: tenantOf(req), userId: req.params.userId, month: monthOf(req.query.month) };
  const overtime = await prisma.payrollOvertime.findUnique({ where: { tenantId_userId_month: key } });
  reply(res, "Approved overtime", overtime);
}));

router.put("/overtime/:userId", authorize("admin"), asyncHandler(async (req, res) => {
  const { month, approvedMinutes, hourlyAmount, reference } = req.body || {};
  const key = { tenantId: tenantOf(req), userId: req.params.userId, month: monthOf(month) };
  const rate = amount(hourlyAmount);
  if (!Number.isInteger(approvedMinutes) || approvedMinutes < 1 || approvedMinutes > 44640 || !rate.greaterThan(0)) {
    throw fail(400, "Enter approved minutes and a positive hourly rate");
  }
  const values = { approvedMinutes, hourlyAmount: rate, reference: field(reference, "overtime approval reference", 120) };
  const saved = await serializable(async (tx) => {
    if (!await tx.user.findFirst({ where: { tenantId: key.tenantId, id: key.userId, role: "staff", status: "active" }, select: { id: true } })) {
      throw fail(404, "Active non-teaching employee not found");
    }
    const slip = await tx.facultyPayslip.findUnique({ where: { tenantId_staffUserId_month: {
      tenantId: key.tenantId, staffUserId: key.userId, month: key.month,
    } }, select: { publishedAt: true, reviewStatus: true } });
    if (slip?.publishedAt || slip?.reviewStatus === "pending" || slip?.reviewStatus === "approved") {
      throw fail(409, "Use a draft outside payroll review before changing overtime");
    }
    const recordRow = await tx.payrollOvertime.upsert({ where: { tenantId_userId_month: key },
      create: { id: newId(), ...key, ...values }, update: values });
    await record(tx, req, recordRow, "Saved approved overtime", "PayrollOvertime");
    return recordRow;
  });
  reply(res, "Approved overtime saved", saved);
}));

router.put("/draft", preparePayroll, asyncHandler(async (req, res) => {
  const { facultyId, staffUserId, month: rawMonth, basic: rawBasic, allowances: rawAllowances, deductions: rawDeductions, useStructure, useAttendance, creditApprovedLeave, statutoryDeductions, useStatutoryRules, useOvertime, halfDayPercent, fullDayPercent } = req.body || {};
  const staff = typeof staffUserId === "string" && staffUserId.length > 0;
  if (staff === (typeof facultyId === "string" && facultyId.length > 0)) throw fail(400, "Choose one employee");
  const tenantId = tenantOf(req);
  const month = monthOf(rawMonth);
  if ((useAttendance === true || useStatutoryRules === true || useOvertime === true) && (!staff || useStructure !== true)) {
    throw fail(400, "Proration, overtime and deduction rules require a non-teaching salary structure");
  }
  const thresholds = halfDayPercent != null || fullDayPercent != null;
  if (thresholds && (useAttendance !== true || !Number.isInteger(halfDayPercent) || !Number.isInteger(fullDayPercent) ||
    halfDayPercent < 1 || fullDayPercent > 100 || halfDayPercent >= fullDayPercent)) {
    throw fail(400, "Choose increasing half-day and full-day percentages between 1 and 100");
  }
  const statutory = statutoryItems(statutoryDeductions, amount);
  const row = await serializable(async (tx) => {
    const employee = staff
      ? await tx.user.findFirst({ where: { tenantId, id: staffUserId, role: "staff", status: "active" }, select: { id: true, name: true } })
      : await tx.faculty.findFirst({ where: { id: facultyId, tenantId }, include: { user: { select: { name: true } } } });
    if (!employee) throw fail(404, "Employee not found");
    const structure = useStructure === true && staff ? await tx.staffSalaryStructure.findUnique({
      where: { tenantId_userId: { tenantId, userId: staffUserId } },
    }) : null;
    if (useStructure === true && !structure) throw fail(409, "Save a salary structure for this non-teaching employee first");
    const fixed = salaryAmounts(structure
      ? [structure.basic.toFixed(2), structure.allowances.toFixed(2), structure.deductions.toFixed(2)]
      : [rawBasic, rawAllowances, rawDeductions]);
    const attendance = useAttendance === true ? await proration(tx, {
      tenantId, userId: staffUserId, month, creditApprovedLeave: creditApprovedLeave === true, halfDayPercent, fullDayPercent,
    }) : null;
    const approved = useOvertime === true ? await tx.payrollOvertime.findUnique({
      where: { tenantId_userId_month: { tenantId, userId: staffUserId, month } },
    }) : null;
    if (useOvertime === true && !approved) throw fail(409, "Save authorized overtime for this employee and month first");
    const overtime = approved ? {
      minutes: approved.approvedMinutes, hourlyAmount: approved.hourlyAmount.toFixed(2), reference: approved.reference,
      amount: approved.hourlyAmount.times(approved.approvedMinutes).dividedBy(60).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toFixed(2),
    } : null;
    const { basic, allowances, deductions, netPay, applied } = calculate(fixed, statutory, attendance,
      useStatutoryRules === true ? structure.statutoryRules : [], month, overtime);
    const calculation = attendance || applied.length || overtime
      ? { attendance, statutory: applied, baseDeductions: fixed.deductions.toFixed(2), ...(overtime && { overtime }) }
      : Prisma.DbNull;
    const key = { tenantId, month, ...(staff ? { staffUserId } : { facultyId }) };
    const where = staff ? { tenantId_staffUserId_month: key } : { tenantId_facultyId_month: key };
    const existing = await tx.facultyPayslip.findUnique({ where });
    if (existing?.publishedAt) throw fail(409, "This payslip has already been published");
    if (existing?.reviewStatus === "pending") throw fail(409, "This draft is pending review");
    const review = existing?.reviewStatus === "approved"
      ? { reviewStatus: "changes_requested", reviewRequestId: null, reviewNote: null }
      : {};
    const data = { ...review, preparedById: req.user.id, employeeName: staff ? employee.name : employee.user.name, employeeCode: staff ? `STAFF-${employee.id}` : employee.employeeId, basic, allowances, deductions, netPay, calculation };
    const saved = await tx.facultyPayslip.upsert({ where, create: { id: newId(), ...key, ...data }, update: data });
    await record(tx, req, saved, "Saved employee payslip draft");
    return saved;
  });
  reply(res, "Payslip draft saved", row);
}));

router.post("/:id/submit-review", preparePayroll, asyncHandler(async (req, res) => {
  const where = {
    id: req.params.id, tenantId: tenantOf(req), publishedAt: null,
    OR: [{ reviewStatus: null }, { reviewStatus: "changes_requested" }],
  };
  const row = await prisma.$transaction(async (tx) => {
    const [submitted] = await tx.facultyPayslip.updateManyAndReturn({ where, data: {
      reviewStatus: "pending", reviewRequestId: newId(), reviewNote: null,
    } });
    if (!submitted) throw fail(409, "No matching draft can be submitted for review");
    await record(tx, req, submitted, "Submitted employee payslip for review");
    return submitted;
  });
  reply(res, "Draft submitted", row);
}));

async function reviewScope(req) {
  const permissions = await leadershipAccess(req);
  if (!permissions.includes("payroll_review")) throw fail(403, "Payroll review permission is required");
  return {
    tenantId: tenantOf(req), publishedAt: null, reviewStatus: "pending",
    AND: [
      { OR: [{ preparedById: null }, { preparedById: { not: req.user.id } }] },
      { OR: [{ staffUserId: null }, { staffUserId: { not: req.user.id } }] },
      { OR: [{ facultyId: null }, { faculty: { userId: { not: req.user.id } } }] },
    ],
  };
}

router.get("/review/:workspace", asyncHandler(async (req, res) => {
  const where = await reviewScope(req);
  const rows = await prisma.facultyPayslip.findMany({
    where: { ...where, month: monthOf(req.query.month) },
    orderBy: [{ employeeName: "asc" }, { id: "asc" }],
    select: { id: true, employeeName: true, employeeCode: true, basic: true, allowances: true,
      deductions: true, netPay: true, reviewRequestId: true, calculation: true },
  });
  reply(res, "Drafts awaiting review", rows);
}));

router.post("/review/:workspace/:id", asyncHandler(async (req, res) => {
  const scope = await reviewScope(req);
  const { decision, requestId, note } = req.body || {};
  if (!["approved", "changes_requested"].includes(decision) || typeof requestId !== "string" || !/^[a-f0-9]{24}$/.test(requestId)) {
    throw fail(400, "Choose a decision for the current review request");
  }
  const reviewNote = typeof note === "string" ? note.trim() : "";
  if (reviewNote.length > 500 || (decision === "changes_requested" && !reviewNote)) {
    throw fail(400, "Enter a reason for requested changes, up to 500 characters");
  }
  const where = { ...scope, id: req.params.id, reviewRequestId: requestId };
  const row = await prisma.$transaction(async (tx) => {
    const [reviewed] = await tx.facultyPayslip.updateManyAndReturn({ where, data: { reviewStatus: decision, reviewNote: reviewNote || null } });
    if (!reviewed) throw fail(409, "This draft is unavailable for your review or has already changed");
    await record(tx, req, reviewed, decision === "approved"
      ? `Approved employee payslip as ${req.params.workspace}`
      : `Requested changes to employee payslip as ${req.params.workspace}`);
    return reviewed;
  });
  reply(res, "Review decision saved", { id: row.id, reviewStatus: row.reviewStatus });
}));

router.post("/:id/publish", authorize("admin"), asyncHandler(async (req, res) => {
  const where = { id: req.params.id, tenantId: tenantOf(req), publishedAt: null,
    OR: [{ reviewStatus: null }, { reviewStatus: "approved" }] };
  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.facultyPayslip.updateManyAndReturn({ where, data: { publishedAt: new Date() } });
    if (!updated.length) throw fail(409, "No matching draft is ready to publish");
    await record(tx, req, updated[0], "Published employee payslip");
    return updated[0];
  });
  reply(res, "Payslip published", row);
}));

router.post("/:id/payment", authorize("admin"), asyncHandler(async (req, res) => {
  const { reference, confirmed, confirmedAmount } = req.body || {};
  if (confirmed !== true || typeof reference !== "string" || !reference.trim() || reference.trim().length > 120) {
    throw fail(400, "Confirm the completed payment and enter its reference");
  }
  const paid = amount(confirmedAmount);
  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.facultyPayslip.updateManyAndReturn({
      where: { id: req.params.id, tenantId: tenantOf(req), publishedAt: { not: null }, paidAt: null, netPay: paid },
      data: { paidAt: new Date(), paymentReference: reference.trim() },
    });
    if (!updated.length) throw fail(409, "No unpaid published payslip matches this amount");
    await record(tx, req, updated[0], "Recorded confirmed employee salary payment");
    return updated[0];
  });
  reply(res, "Payment recorded", row);
}));

router.get("/mine", authorize("faculty", "staff", "hod", "accountant"), asyncHandler(async (req, res) => {
  const rows = await prisma.facultyPayslip.findMany({
    where: { tenantId: tenantOf(req), ...ownPayroll(req), publishedAt: { not: null } },
    omit: { preparedById: true, reviewStatus: true, reviewRequestId: true, reviewNote: true },
    orderBy: { month: "desc" },
  });
  const personal = rows.map(({ calculation, ...row }) => ({
    ...row, calculation: calculation && {
      ...calculation, statutory: (calculation.statutory || []).map(({ label, amount }) => ({ label, amount })),
      ...(calculation.overtime && { overtime: { minutes: calculation.overtime.minutes, amount: calculation.overtime.amount, hourlyAmount: calculation.overtime.hourlyAmount } }),
    },
  }));
  reply(res, "My payslips", personal);
}));

router.get("/:id/pdf", authorize("admin", "faculty", "staff", "hod", "accountant"), asyncHandler(async (req, res) => {
  const where = { id: req.params.id, tenantId: tenantOf(req), publishedAt: { not: null } };
  if (req.user.role !== "admin") Object.assign(where, ownPayroll(req));
  const row = await prisma.facultyPayslip.findFirst({ where });
  if (!row) throw fail(404, "Payslip not found");
  const doc = new PDFDocument({ size: "A4", margin: 48 });
  doc.fontSize(22).text(row.staffUserId ? "Staff Payslip" : "Faculty Payslip");
  doc.moveDown().fontSize(13).text(req.tenant.name).text(row.month);
  doc.moveDown().text(`${row.employeeName} · ${row.employeeCode}`);
  for (const [label, value] of [["Basic salary", row.basic], ["Allowances", row.allowances], ["Deductions", row.deductions], ["Net pay", row.netPay]]) {
    doc.moveDown().text(`${label}: INR ${value.toFixed(2)}`);
  }
  if (row.calculation?.attendance) {
    const { paidDays, scheduledDays } = row.calculation.attendance;
    doc.moveDown().text(`Paid shift days: ${paidDays} / ${scheduledDays}`);
  }
  if (row.calculation?.overtime) doc.moveDown().text(`Overtime: ${row.calculation.overtime.minutes} min · INR ${row.calculation.overtime.amount}`);
  for (const item of row.calculation?.statutory || []) doc.text(`${item.label}: INR ${item.amount}`);
  doc.moveDown().text(row.paidAt ? `Payment recorded: ${row.paymentReference}` : "Payment pending");
  const pdf = await renderToBuffer(doc);
  res.type("application/pdf").attachment(`payslip-${row.month}.pdf`).send(pdf);
}));

module.exports = router;
