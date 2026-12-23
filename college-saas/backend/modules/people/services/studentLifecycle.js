const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { limitsFor } = require("../../../config/plans");
const { fail, reply, serializable, tenantOf } = require("../../operations/services/operations");
const { field, page, pageData } = require("../../operations/services/campusWorkflow");

const transitions = {
  advance_semester: { from: ["active"], to: "active" },
  detain: { from: ["active"], to: "detained" },
  resume: { from: ["detained"], to: "active" },
  withdraw: { from: ["active", "detained"], to: "discontinued" },
  transfer_out: { from: ["active", "detained"], to: "discontinued" },
  readmit: { from: ["discontinued"], to: "active" },
  graduate: { from: ["active"], to: "alumni" },
};
const auditScope = (req) => ({
  tenantId: tenantOf(req), module: "student_lifecycle", entityType: "Student", entityId: req.params.id,
});

function verifyAccess(req) {
  if (req.impersonatedBy) throw fail(403, "Student lifecycle management is unavailable in support mode");
  if (!/^[a-f0-9]{24}$/.test(req.params.id)) throw fail(404, "Student not found");
}

const history = asyncHandler(async (req, res) => {
  verifyAccess(req);
  const student = await prisma.student.findFirst({
    where: { tenantId: tenantOf(req), id: req.params.id },
    select: { studentStatus: true, year: true, semester: true, section: true, updatedAt: true, branch: { select: { totalYears: true, termsPerYear:true, gradingPolicy:true } } },
  });
  if (!student) throw fail(404, "Student not found");
  const rows = await prisma.auditLog.findMany({
    where: auditScope(req), ...page(req), orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, action: true, userName: true, createdAt: true, meta: true },
  });
  res.set("Cache-Control", "private, no-store");
  reply(res, "Student lifecycle history", { student, ...pageData(rows) });
});

const change = asyncHandler(async (req, res) => {
  verifyAccess(req);
  const { tenantId, id: userId, name: userName, role } = req.user;
  const { action, expectedUpdatedAt } = req.body || {};
  if (typeof action !== "string" || !Object.hasOwn(transitions, action)) throw fail(400, "Choose a lifecycle action");
  const reason = field(req.body.reason, "a decision reason or reference", 300);
  const destination = action === "transfer_out" ? field(req.body.destination, "destination institution", 160) : null;
  const { from, to } = transitions[action];

  const result = await serializable(async (tx) => {
    const where = { tenantId, id: req.params.id };
    const student = await tx.student.findUnique({ where, include: { branch: { select: { totalYears: true, termsPerYear:true, gradingPolicy:true } } } });
    if (!student) throw fail(404, "Student not found");
    if (expectedUpdatedAt !== student.updatedAt.toISOString()) throw fail(409, "This student changed. Close and reopen the lifecycle record.");
    if (!from.includes(student.studentStatus)) throw fail(409, "This student’s current status does not allow the selected action");
    if (action === "graduate" && (student.year !== student.branch.totalYears || student.semester !== student.branch.totalYears * student.branch.termsPerYear)) {
      throw fail(409, "Graduation can be recorded from the final semester of the program");
    }
    if (["graduate","advance_semester"].includes(action) && student.branch.gradingPolicy) {
      const progress=await require('../../academics/services/academicProgress').progress(student,tx);
      if (!progress.eligible) throw fail(409,"Published results do not satisfy the program backlog policy");
    }
    if (to === "active" && student.studentStatus !== "active") {
      const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { plan: true, limitOverrides: true } });
      const limit = limitsFor(tenant).students;
      if (limit != null && await tx.student.count({ where: { tenantId, studentStatus: "active" } }) >= limit) {
        throw fail(402, "The college has reached its active student limit");
      }
    }
    const data = { studentStatus: to };
    if (action === "advance_semester") {
      if (student.semester >= student.year * student.branch.termsPerYear || !require("../../../utils/programTerms").validTerm(student.year,student.semester,student.branch.termsPerYear) || student.year > student.branch.totalYears) {
        throw fail(409, "Use year promotion for a move to the next program year");
      }
      data.semester = student.semester + 1;
      const sections = await tx.section.findMany({
        where: { tenantId, branchId: student.branchId, year: student.year, semester: data.semester }, select: { name: true },
      });
      data.section = field(req.body.section ?? student.section, "destination section", 80);
      if (sections.length ? !sections.some(({ name }) => name === data.section) : data.section !== student.section) {
        throw fail(400, "Choose a configured destination section, or retain the current section if none exist");
      }
    }
    const updated = await tx.student.update({ where, data });
    if (to === "discontinued" || to === "alumni") {
      const changedAt = new Date();
      await tx.libraryReservation.updateMany({
        where: { tenantId, studentId: student.id, status: "waiting" }, data: { status: "cancelled", closedAt: changedAt },
      });
      await tx.academicDuty.updateMany({
        where: { tenantId, studentId: student.id, endedAt: null }, data: { endedAt: changedAt },
      });
    }
    await tx.auditLog.create({ data: {
      ...auditScope(req), id: newId(), userId, userName, role, action,
      meta: { fromStatus: student.studentStatus, toStatus: updated.studentStatus, fromSemester: student.semester,
        toSemester: updated.semester, fromSection: student.section, toSection: updated.section, reason, destination },
    } });
    return { studentStatus: updated.studentStatus, semester: updated.semester, section: updated.section };
  });
  reply(res, "Student lifecycle action recorded", result);
});

module.exports = { history, change };
