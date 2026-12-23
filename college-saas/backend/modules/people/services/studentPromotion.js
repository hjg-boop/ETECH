const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { fail, reply, tenantOf, serializable } = require("../../operations/services/operations");
const { page, pageData, record } = require("../../operations/services/campusWorkflow");

const isId = (value) => typeof value === "string" && /^[a-f0-9]{24}$/.test(value);
const historyFields = { id: true, fromYear: true, fromSemester: true, fromSection: true,
  toYear: true, toSemester: true, toSection: true, academicYear: true, promotedAt: true };
const historyOrder = [{ promotedAt: "desc" }, { id: "desc" }];

async function scope(db, tenantId, input) {
  const { branchId, academicYearId, fromYear, fromSemester } = input;
  const year = Number(fromYear);
  const semester = Number(fromSemester);
  if (!isId(branchId) || !isId(academicYearId) || !Number.isInteger(year) || year < 1 || year > 10 || !Number.isInteger(semester)) throw fail(400, "Choose a program, current year, semester, and destination academic year.");
  const [branch, academicYear] = await Promise.all([
    db.branch.findFirst({ where: { tenantId, id: branchId }, select: { totalYears: true, termsPerYear:true } }),
    db.academicYear.findFirst({ where: { tenantId, id: academicYearId }, select: { label: true } }),
  ]);
  if (!branch || !academicYear) throw fail(404, "Program or academic year was not found in this college.");
  if (year >= branch.totalYears) throw fail(400, "This program has no next year for the selected class.");
  if(!require('../../../utils/programTerms').validTerm(year,semester,branch.termsPerYear)) throw fail(400,'Term does not match the program year.');
  const toYear = year + 1;
  const toSemester = year * branch.termsPerYear + 1;
  const sections = await db.section.findMany({ where: { tenantId, branchId, year: toYear, semester: toSemester },
    orderBy: { name: "asc" }, select: { name: true } });
  return { where: { tenantId, branchId, year, semester, studentStatus: "active", user: { status: "active" } },
    academicYear: academicYear.label, toYear, toSemester, sections: sections.map(({ name }) => name) };
}

const preview = asyncHandler(async (req, res) => {
  if (req.impersonatedBy) throw fail(403, "Student promotion is unavailable during support access.");
  const { where, ...target } = await scope(prisma, tenantOf(req), req.query);
  const rows = await prisma.student.findMany({ where, orderBy: [{ rollNumber: "asc" }, { id: "asc" }],
    select: { id: true, rollNumber: true, section: true, updatedAt: true, user: { select: { name: true } } }, ...page(req) });
  res.set("Cache-Control", "private, no-store");
  reply(res, "Students ready for review", { ...target, ...pageData(rows) });
});

const promote = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  if (req.impersonatedBy) throw fail(403, "Student promotion is unavailable during support access.");
  const { students, destinationSection } = req.body || {};
  if (!Array.isArray(students) || students.length < 1 || students.length > 100 ||
    (destinationSection !== undefined && (typeof destinationSection !== "string" || destinationSection.length > 80))) {
    throw fail(400, "Select between one and 100 students and choose a destination section.");
  }
  const checks = students.map((student) => {
    const timestamp = student?.updatedAt;
    const updatedAt = typeof timestamp === "string" ? new Date(timestamp) : null;
    if (!isId(student?.id) || !updatedAt || !Number.isFinite(updatedAt.getTime()) || updatedAt.toISOString() !== timestamp) {
      throw fail(400, "Refresh the student list and select the students again.");
    }
    return { id: student.id, updatedAt };
  });
  if (new Set(checks.map(({ id }) => id)).size !== checks.length) throw fail(400, "Each student can be selected only once.");

  const result = await serializable(async (tx) => {
    const target = await scope(tx, tenantId, req.body);
    const section = destinationSection || null;
    if (section && !target.sections.includes(section)) throw fail(400, "Choose a configured destination section.");
    const where = { ...target.where, OR: checks };
    const rows = await tx.student.findMany({ where, select: { id: true, section: true } });
    if (rows.length !== checks.length) throw fail(409, "A student record changed or is outside the selected class. Refresh and review the list.");
    if (!section && target.sections.length && rows.some((row) => !target.sections.includes(row.section))) {
      throw fail(400, "Choose a destination section for students whose current section does not exist in the next year.");
    }
    const data = { year: target.toYear, semester: target.toSemester, ...(section && { section }) };
    const { count } = await tx.student.updateMany({ where, data });
    if (count !== rows.length) throw fail(409, "The selected class changed. Refresh and review the list.");
    const promotions = rows.map((row) => ({ id: newId(), tenantId, studentId: row.id, fromYear: target.where.year,
      fromSemester: target.where.semester, fromSection: row.section, toYear: target.toYear, toSemester: target.toSemester,
      toSection: section || row.section, academicYear: target.academicYear }));
    await tx.studentPromotion.createMany({ data: promotions });
    await record(tx, req, "StudentPromotion", promotions[0].id, `Promoted ${count} student(s) from Year ${target.where.year} to Year ${target.toYear}`);
    return { count, year: target.toYear, semester: target.toSemester, academicYear: target.academicYear };
  });
  reply(res, "Student promotion recorded", result);
});

const myHistory = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const rows = await prisma.studentPromotion.findMany({ where: { tenantId, student: { userId: req.user.id } },
    orderBy: historyOrder, select: historyFields, take: 20 });
  res.set("Cache-Control", "private, no-store");
  reply(res, "Your year changes", rows);
});

const latestPromotion = (tenantId, studentId, student) => prisma.studentPromotion.findFirst({
  where: { tenantId, studentId, ...(student && { toYear: student.year, toSemester: student.semester }) },
  orderBy: historyOrder, select: historyFields,
});

module.exports = { preview, promote, myHistory, latestPromotion };
