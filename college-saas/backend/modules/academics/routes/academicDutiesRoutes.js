const express = require("express");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { fail, reply, serializable } = require("../../operations/services/operations");
const { field, page, pageData, record } = require("../../operations/services/campusWorkflow");

const router = express.Router();
const handle = (work) => asyncHandler((req, res) => work(req, res, req.user.tenantId));
const isId = (value) => typeof value === "string" && /^[a-f0-9]{24}$/.test(value);
const activeStudents = { in: ["active", "detained"] };
const details = {
  faculty: { select: { employeeId: true, user: { select: { name: true } } } },
  student: { select: { rollNumber: true, user: { select: { name: true } } } },
  department: { select: { code: true } },
};

router.use(protect, authorize("admin", "hod", "faculty", "student"), (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Academic duties are unavailable in support mode"));
  next();
});

function manageScope(req, tenantId) {
  if (req.user.role !== "hod") return { tenantId };
  if (!req.user.departmentId) throw fail(403, "A department assignment is required");
  return { tenantId, departmentId: req.user.departmentId };
}

router.get("/students", authorize("admin", "hod"), handle(async (req, res, tenantId) => {
  const { departmentId } = manageScope(req, tenantId);
  const query = field(req.query.search, "student search", 100);
  const search = { contains: query.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" };
  const rows = await prisma.student.findMany({
    where: { tenantId, studentStatus: activeStudents, ...(departmentId && { branch: { departmentId } }),
      OR: [{ rollNumber: search }, { user: { name: search } }] },
    select: { id: true, rollNumber: true, user: { select: { name: true } }, branch: { select: { departmentId: true } } },
    orderBy: [{ rollNumber: "asc" }, { id: "asc" }], take: 25,
  });
  reply(res, "Student matches", rows);
}));

router.get("/", handle(async (req, res, tenantId) => {
  const role = req.user.role;
  const where = manageScope(req, tenantId);
  if (role === "faculty") where.faculty = { userId: req.user.id };
  if (role === "student") Object.assign(where, {
    student: { userId: req.user.id, studentStatus: activeStudents }, faculty: { user: { status: "active" } }, kind: "mentor", endedAt: null,
  });
  else if (req.query.state !== "all") where.endedAt = null;
  const rows = await prisma.academicDuty.findMany({
    where, include: details, ...page(req), orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...(role === "student" && { omit: { instruction: true, studentId: true, facultyId: true } }),
  });
  reply(res, "Academic duties", pageData(rows));
}));

router.post("/", authorize("admin", "hod"), handle(async (req, res, tenantId) => {
  const { kind, facultyId, studentId } = req.body || {};
  if (!["mentor", "lab"].includes(kind) || !isId(facultyId) || (kind === "mentor" && !isId(studentId))) {
    throw fail(400, "Choose a duty type and the required staff or student records");
  }
  const label = kind === "lab" ? field(req.body.label, "lab name or room", 120) : null;
  const instruction = field(req.body.instruction, "assignment details", 500, false);
  const labKey = label?.replace(/\s+/g, " ").toLowerCase() || null;
  let duty;
  try {
    duty = await serializable(async (tx) => {
      await tx.$queryRaw`SELECT id FROM faculties WHERE "tenantId" = ${tenantId} AND id = ${facultyId} FOR UPDATE`;
      const faculty = await tx.faculty.findFirst({
        where: { ...manageScope(req, tenantId), id: facultyId, user: { status: "active" } },
        select: { departmentId: true, userId: true },
      });
      if (!faculty) throw fail(404, "Active faculty member not found in your scope");
      if (kind === "mentor") {
        await tx.$queryRaw`SELECT id FROM students WHERE "tenantId" = ${tenantId} AND id = ${studentId} FOR UPDATE`;
        const student = await tx.student.findFirst({
          where: { tenantId, id: studentId, studentStatus: activeStudents, branch: { departmentId: faculty.departmentId } },
          select: { id: true },
        });
        if (!student) throw fail(404, "Eligible student not found in the faculty member’s department");
      }
      const row = await tx.academicDuty.create({ data: {
        id: newId(), tenantId, departmentId: faculty.departmentId, facultyId, kind,
        studentId: kind === "mentor" ? studentId : null, label, labKey, instruction,
      } });
      await tx.notification.create({ data: {
        id: newId(), tenantId, userId: faculty.userId, type: "academic",
        title: kind === "mentor" ? "Mentor assignment" : "Lab responsibility assigned",
        link: "/faculty/academic-duties",
      } });
      await record(tx, req, "AcademicDuty", row.id, kind === "mentor" ? "Assigned student mentor" : "Assigned lab responsibility");
      return row;
    });
  } catch (error) {
    if (error.code === "P2002") throw fail(409, "An active assignment already exists. End it before reassigning.");
    if (error.code === "P2003") throw fail(409, "The selected faculty or student record changed");
    throw error;
  }
  reply(res, "Academic duty assigned", duty, 201);
}));

router.patch("/:id/end", authorize("admin", "hod"), handle(async (req, res, tenantId) => {
  if (!isId(req.params.id)) throw fail(404, "Academic duty not found");
  const reason = field(req.body?.reason, "end reason", 240);
  await serializable(async (tx) => {
    const where = { ...manageScope(req, tenantId), id: req.params.id, endedAt: null };
    const changed = await tx.academicDuty.updateMany({ where, data: { endedAt: new Date() } });
    if (changed.count !== 1) throw fail(404, "Active academic duty not found");
    await record(tx, req, "AcademicDuty", req.params.id, `Ended academic duty: ${reason}`);
  });
  reply(res, "Academic duty ended", {});
}));

module.exports = router;
