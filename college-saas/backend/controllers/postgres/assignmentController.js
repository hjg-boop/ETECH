const asyncHandler = require("express-async-handler");
const prisma = require("../../services/db/prisma");
const { newId } = require("../../services/db/id");
const { fail, tenantOf, reply, shape, text, quantity, studentName, shapeStudent } = require("../../services/postgres/operations");
const { buildAccess } = require("../../services/postgres/midResults");
const { storeFile, deleteStoredFile } = require("../../services/fileStorage");
const { audit } = require("../../services/postgres/audit");

const include = { subject: true, branch: true, createdBy: { select: { id: true, name: true } } };
const format = (row) => ({ ...shape(row), subject: shape(row.subject) || row.subjectId, branch: shape(row.branch) || row.branchId,
  createdBy: shape(row.createdBy) || row.createdById });
const submissionShape = (row) => ({ ...shape(row), assignment: row.assignmentId, student: shapeStudent(row.student) || row.studentId });
const studentFor = (req) => prisma.student.findFirst({
  where: { tenantId: tenantOf(req), userId: String(req.user._id) },
  select: { id: true, branchId: true, year: true, semester: true, section: true },
});
const upload = (req, folder) => storeFile(req, { buffer: req.file.buffer, originalName: req.file.originalname, mimeType: req.file.mimetype, folder });
const fileFields = (stored) => stored ? { fileUrl: stored.url, publicId: stored.publicId, resourceType: stored.resourceType } : {};
const cleanup = (stored) => deleteStoredFile(stored).catch((error) => console.error("Assignment file cleanup failed:", error.message));

const getAssignments = asyncHandler(async (req, res) => {
  const { subject, branch, year, semester, section } = req.query;
  const where = { tenantId: tenantOf(req) };
  if (subject) where.subjectId = String(subject);
  if (branch) where.branchId = String(branch);
  if (year) where.year = quantity(year, "year", 1);
  if (semester) where.semester = quantity(semester, "semester", 1);
  if (section) where.section = String(section).toUpperCase();
  const rows = await prisma.assignment.findMany({ where, include, orderBy: { createdAt: "desc" } });
  reply(res, "Assignments fetched", rows.map(format));
});

const getMyAssignments = asyncHandler(async (req, res) => {
  const student = await studentFor(req);
  if (!student) return reply(res, "Assignments fetched", []);
  const { id: studentId, ...classroom } = student;
  const rows = await prisma.assignment.findMany({
    where: { tenantId: tenantOf(req), ...classroom }, include: { ...include, submissions: { where: { studentId } } },
    orderBy: { createdAt: "desc" },
  });
  reply(res, "Assignments fetched", rows.map(({ submissions, ...row }) => ({
    ...format(row), mySubmission: submissions[0] ? submissionShape(submissions[0]) : null,
  })));
});

const createAssignment = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const input = req.body;
  const data = {
    id: newId(), tenantId, title: text(input.title, "title", true), description: text(input.description, "description"),
    branchId: text(input.branch, "branch", true), subjectId: text(input.subject, "subject", true),
    year: quantity(input.year, "year", 1), semester: quantity(input.semester, "semester", 1),
    section: text(input.section || "A", "section", true).toUpperCase(), createdById: String(req.user._id),
    dueDate: input.dueDate ? new Date(input.dueDate) : null,
  };
  if (data.dueDate && !Number.isFinite(data.dueDate.getTime())) throw fail(400, "Invalid due date");
  if (!(await prisma.subject.findFirst({ where: { tenantId, id: data.subjectId, branchId: data.branchId, year: data.year, semester: data.semester }, select: { id: true } }))) {
    throw fail(400, "Choose an existing subject for this class");
  }
  const access = await buildAccess(req);
  if (!(await access.can({ branch: data.branchId, year: data.year, section: data.section }, data.subjectId, data.semester))) {
    throw fail(403, "You are not assigned to teach this subject for this class");
  }
  const stored = req.file ? await upload(req, "assignments") : null;
  let row;
  try {
    row = await prisma.assignment.create({ data: { ...data, ...fileFields(stored) }, include });
  } catch (error) {
    await cleanup(stored);
    throw error;
  }
  await audit(req, tenantId, { action: `Posted assignment "${data.title}"`, module: "assignments" });
  reply(res, "Assignment created", format(row), 201);
});

async function assignmentFor(req, owner = false) {
  const row = await prisma.assignment.findUnique({ where: { tenantId: tenantOf(req), id: req.params.id } });
  if (!row) throw fail(404, "Assignment not found");
  if (owner && req.user.role !== "admin" && row.createdById !== String(req.user._id)) throw fail(403, "You do not own this assignment");
  return row;
}

const deleteAssignment = asyncHandler(async (req, res) => {
  const row = await assignmentFor(req, true);
  if (row.fileUrl) await deleteStoredFile(row);
  await prisma.assignment.deleteMany({ where: { id: row.id, tenantId: row.tenantId } });
  await audit(req, row.tenantId, { action: `Deleted assignment "${row.title}"`, module: "assignments" });
  reply(res, "Assignment deleted", {});
});

const submitAssignment = asyncHandler(async (req, res) => {
  if (!req.file) throw fail(400, "A file is required");
  const [row, student] = await Promise.all([assignmentFor(req), studentFor(req)]);
  if (!student || ["branchId", "year", "semester", "section"].some((field) => student[field] !== row[field])) {
    throw fail(403, "This assignment is not for your class");
  }
  const stored = await upload(req, "submissions");
  try {
    const recorded = await prisma.assignmentSubmission.create({ data: {
      id: newId(), tenantId: row.tenantId, assignmentId: row.id, studentId: student.id, ...fileFields(stored),
      status: row.dueDate && new Date() > row.dueDate ? "late" : "submitted",
    } });
    reply(res, "Assignment submitted", submissionShape(recorded), 201);
  } catch (error) {
    await cleanup(stored);
    if (error.code === "P2002") throw fail(400, "You have already submitted this assignment");
    if (error.code === "P2003") throw fail(404, "Assignment not found");
    throw error;
  }
});

const getSubmissions = asyncHandler(async (req, res) => {
  const row = await assignmentFor(req, true);
  const submissions = await prisma.assignmentSubmission.findMany({
    where: { tenantId: row.tenantId, assignmentId: row.id }, include: { student: studentName }, orderBy: { submittedAt: "desc" },
  });
  reply(res, "Submissions fetched", submissions.map(submissionShape));
});

const gradeSubmission = asyncHandler(async (req, res) => {
  const where = { tenantId: tenantOf(req), id: req.params.id };
  const row = await prisma.assignmentSubmission.findUnique({ where, include: { assignment: { select: { createdById: true } } } });
  if (!row) throw fail(404, "Submission not found");
  if (req.user.role !== "admin" && row.assignment.createdById !== String(req.user._id)) throw fail(403, "You do not own this assignment");
  const data = {};
  if (req.body.grade !== undefined) {
    data.grade = req.body.grade == null || req.body.grade === "" ? null : Number(req.body.grade);
    if (data.grade !== null && !Number.isFinite(data.grade)) throw fail(400, "Invalid grade");
  }
  if (req.body.feedback !== undefined) data.feedback = text(req.body.feedback, "feedback");
  const updated = await prisma.assignmentSubmission.update({ where, data }).catch((error) => {
    if (error.code === "P2025") throw fail(404, "Submission not found");
    throw error;
  });
  reply(res, "Submission graded", submissionShape(updated));
});

module.exports = { getAssignments, getMyAssignments, createAssignment, deleteAssignment, submitAssignment, getSubmissions, gradeSubmission };
