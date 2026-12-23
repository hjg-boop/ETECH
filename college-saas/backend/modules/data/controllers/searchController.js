const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { reply, shape, tenantOf } = require("../../operations/services/operations");
const { visibleNotices, noticeShape } = require("../../communications/services/noticeQueries");

const globalSearch = asyncHandler(async (req, res) => {
  const term = String(req.query.q || "").trim().slice(0, 160).replace(/[\\%_]/g, "\\$&");
  if (term.length < 2) return reply(res, "Search results", {});
  const tenantId = tenantOf(req);
  const { role, departmentId } = req.user;
  if (role === "hod" && !departmentId) return reply(res, "Search results", {});
  const match = { contains: term, mode: "insensitive" };
  const dept = role === "hod" ? { departmentId } : {};
  const person = { select: { id: true, name: true, email: true } };
  const tasks = {
    documents: prisma.document.findMany({ where: { tenantId, title: match }, take: 8 }),
    notices: prisma.notice.findMany({ where: { ...await visibleNotices(prisma, tenantId, req.user), title: match }, take: 8 })
      .then((rows) => rows.map(noticeShape)),
  };
  if (["admin", "hod", "faculty", "accountant"].includes(role)) {
    tasks.students = prisma.student.findMany({
      where: { tenantId, rollNumber: match, ...(departmentId && role === "hod" ? { branch: { departmentId } } : {}) },
      include: { user: person, branch: { select: { id: true, code: true } } }, take: 8,
    });
    if (role !== "accountant") tasks.faculty = prisma.faculty.findMany({ where: { tenantId, ...dept, employeeId: match }, include: { user: person }, take: 8 });
  }
  if (role !== "accountant") tasks.subjects = prisma.subject.findMany({
    where: { tenantId, ...dept, OR: [{ subjectCode: match }, { subjectName: match }] }, take: 8,
  });
  if (role === "admin") {
    const where = { tenantId, OR: [{ name: match }, { code: match }] };
    tasks.departments = prisma.department.findMany({ where, take: 8 });
    tasks.branches = prisma.branch.findMany({ where, take: 8 });
  }
  const results = await Promise.all(Object.entries(tasks).map(async ([key, query]) => [key, (await query).map(shape)]));
  reply(res, "Search results", Object.fromEntries(results.filter(([, rows]) => rows.length)));
});

module.exports = { globalSearch };
