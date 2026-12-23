const express = require("express");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { fail, reply, serializable } = require("../../operations/services/operations");
const { day, field, page, pageData, record, today } = require("../../operations/services/campusWorkflow");

const router = express.Router();
const kinds = ["lesson_plan", "teaching_diary", "syllabus_progress"];
const handle = (handler) => asyncHandler((req, res) => handler(req, res, req.user.tenantId));
const isId = (value) => typeof value === "string" && /^[a-f0-9]{24}$/.test(value);

router.use(protect, authorize("faculty", "hod", "admin"), (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Teaching records are unavailable in support mode"));
  next();
});

function scope(req, tenantId) {
  const where = { tenantId, kind: { in: kinds } };
  if (req.user.role === "faculty") where.ownerId = req.user.id;
  if (req.user.role === "hod") {
    if (!req.user.departmentId) throw fail(403, "A department assignment is required");
    where.departmentId = req.user.departmentId;
  }
  return where;
}

router.get("/", handle(async (req, res, tenantId) => {
  const where = scope(req, tenantId);
  const { kind, state } = req.query;
  if (kind) {
    if (!kinds.includes(kind)) throw fail(400, "Choose a teaching record type");
    where.kind = kind;
  }
  if (state) {
    if (!["submitted", "returned", "approved"].includes(state)) throw fail(400, "Choose a teaching record status");
    where.state = state;
  }
  const rows = await prisma.governanceRecord.findMany({
    where, ...page(req), orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { owner: { select: { name: true } }, department: { select: { code: true } } },
  });
  reply(res, "Teaching records", pageData(rows));
}));

function teachingDetails(body, kind) {
  const date = day(body.date, "teaching date");
  if (kind !== "lesson_plan" && date > today()) throw fail(400, "Use a current or past teaching date");
  const payload = { date: body.date };
  if (kind === "syllabus_progress") {
    const percentage = body.percentage;
    if (!Number.isInteger(percentage) || percentage < 0 || percentage > 100) throw fail(400, "Enter completion from 0 to 100 percent");
    payload.percentage = percentage;
  }
  return { payload, title: field(body.title, "topic or unit", 150), details: field(body.details, "teaching details", 2000) };
}

router.post("/", authorize("faculty"), handle(async (req, res, tenantId) => {
  const { kind, assignmentId } = req.body || {};
  if (!kinds.includes(kind) || !isId(assignmentId)) throw fail(400, "Choose a record type and an assigned class");
  const { payload, ...details } = teachingDetails(req.body, kind);
  const row = await serializable(async (tx) => {
    const assignment = await tx.facultyAssignment.findFirst({
      where: { tenantId, id: assignmentId, faculty: { userId: req.user.id } },
      include: { subject: { select: { subjectCode: true, subjectName: true } }, branch: { select: { code: true } } },
    });
    if (!assignment) throw fail(404, "Teaching assignment not found");
    const result = await tx.governanceRecord.create({ data: {
      id: newId(), tenantId, departmentId: assignment.departmentId, ownerId: req.user.id, createdById: req.user.id,
      kind, state: "submitted", ...details,
      payload: { ...payload, assignmentId, subject: assignment.subject.subjectName, subjectCode: assignment.subject.subjectCode,
        branch: assignment.branch.code, year: assignment.year, semester: assignment.semester, section: assignment.section },
    } });
    await record(tx, req, "TeachingRecord", result.id, "Submitted teaching record");
    return result;
  });
  reply(res, "Teaching record submitted", row, 201);
}));

router.patch("/:id/resubmit", authorize("faculty"), handle(async (req, res, tenantId) => {
  const body = req.body || {};
  await serializable(async (tx) => {
    const where = { ...scope(req, tenantId), id: req.params.id, state: "returned" };
    const current = await tx.governanceRecord.findFirst({ where });
    if (!current) throw fail(404, "Returned teaching record not found");
    if (current.updatedAt.toISOString() !== body.expectedUpdatedAt) throw fail(409, "Refresh the teaching record and try again");
    const { payload, ...details } = teachingDetails(body, current.kind);
    await tx.governanceRecord.update({ where, data: { ...details, payload: { ...current.payload, ...payload }, state: "submitted", decisionNote: null } });
    await record(tx, req, "TeachingRecord", current.id, "Resubmitted teaching record");
  });
  reply(res, "Teaching record resubmitted", {});
}));

router.patch("/:id/review", authorize("hod", "admin"), handle(async (req, res, tenantId) => {
  const { decision, expectedUpdatedAt } = req.body || {};
  if (!["approved", "returned"].includes(decision)) throw fail(400, "Choose approve or return");
  const note = field(req.body.note, "review note", 500, decision === "returned");
  await serializable(async (tx) => {
    const where = { ...scope(req, tenantId), id: req.params.id, state: "submitted" };
    const current = await tx.governanceRecord.findFirst({ where });
    if (!current) throw fail(404, "Submitted teaching record not found");
    if (current.updatedAt.toISOString() !== expectedUpdatedAt) throw fail(409, "Refresh the teaching record and try again");
    await tx.governanceRecord.update({ where, data: { state: decision, decisionNote: note } });
    await tx.notification.create({ data: {
      id: newId(), tenantId, userId: current.ownerId, title: `Teaching record ${decision}`, message: current.title,
      type: "academic", link: "/faculty/teaching-records",
    } });
    await record(tx, req, "TeachingRecord", current.id, `Teaching record ${decision}`);
  });
  reply(res, "Teaching review saved", {});
}));

module.exports = router;
