const { Prisma } = require("@prisma/client");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { publicationGate } = require("./resultReviews");
const { fail, tenantOf, serializable } = require("../../operations/services/operations");

const classFields = { branchId: true, year: true, semester: true, section: true };
const studentView = (row) => row && { ...row, _id: row.id, branch: row.branchId };
const facultyFor = (tenantId, user) => prisma.faculty.findFirst({
  where: { tenantId, userId: String(user._id) }, select: { id: true },
});

async function assertHodOwnsBranch(req, branchId) {
  if (req.user.role !== "hod" || req.examinationCell) return;
  if (!req.user.department || !(await prisma.branch.findFirst({
    where: { tenantId: tenantOf(req), id: branchId, departmentId: String(req.user.department) }, select: { id: true },
  }))) throw fail(403, "You can only access your own department's data");
}

async function buildAccess(req) {
  const tenantId = tenantOf(req);
  if (req.user.role === "admin" || req.examinationCell) return { can: () => true };
  if (req.user.role === "hod") {
    if (!req.user.department) throw fail(403, "No department is linked to your account");
    const branches = await prisma.branch.findMany({
      where: { tenantId, departmentId: String(req.user.department) }, select: { id: true },
    });
    const ids = new Set(branches.map(({ id }) => id));
    return { can: (student) => ids.has(student.branch) };
  }
  if (req.user.role !== "faculty") throw fail(403, "Not allowed");
  const faculty = await facultyFor(tenantId, req.user);
  if (!faculty) throw fail(403, "No faculty profile is linked to your account");
  const cache = new Map();
  return {
    async can(student, subjectId, semester) {
      const where = {
        tenantId, facultyId: faculty.id, branchId: student.branch, year: student.year, semester,
        ...(student.section ? { section: student.section } : {}),
      };
      const key = JSON.stringify([where, subjectId]);
      if (!cache.has(key)) {
        cache.set(key, (async () => {
          const assigned = await prisma.facultyAssignment.findFirst({ where: { ...where, subjectId }, select: { id: true } });
          if (assigned) return true;
          return Boolean(await prisma.subject.findFirst({
            where: { tenantId, id: subjectId, facultyId: faculty.id, branchId: student.branch, year: student.year, semester },
            select: { id: true },
          }));
        })());
      }
      return cache.get(key);
    },
  };
}

async function classes(req) {
  const tenantId = tenantOf(req);
  const distinct = ["branchId", "year", "semester", "section"];
  if (req.user.role === "faculty" && !req.examinationCell) {
    const faculty = await facultyFor(tenantId, req.user);
    return faculty ? prisma.facultyAssignment.findMany({ where: { tenantId, facultyId: faculty.id }, select: classFields, distinct }) : [];
  }
  const where = { tenantId };
  if (req.user.role === "hod" && !req.examinationCell) {
    if (!req.user.department) throw fail(403, "No department is linked to your account");
    where.branch = { departmentId: String(req.user.department) };
  }
  return prisma.student.findMany({ where, select: classFields, distinct });
}

async function saveJobs(req, jobs, source, buildWrite) {
  const tenantId = tenantOf(req);
  const canonical = new Map();
  for (const job of jobs) canonical.set(JSON.stringify(job.key), job);
  const upserts = [];
  const removals = [];
  const facultyEdit = req.user.role === "faculty" || req.examinationCell === true;
  for (const job of canonical.values()) {
    const key = {
      studentId: job.key.student, subjectId: job.key.subject,
      semester: job.key.semester, examType: job.key.examType,
    };
    if (job.remove) {
      removals.push(key);
    } else {
      const { enteredBy, status: _status, ...value } = buildWrite(req.user.role, job.value, req.user._id, source).$set;
      upserts.push({ id: newId(), ...key, ...value, enteredById: String(enteredBy) });
    }
  }

  const returnToDraft = Prisma.sql`${facultyEdit} OR EXISTS (
    SELECT 1 FROM students s JOIN result_reviews r
      ON r."tenantId" = s."tenantId" AND r."branchId" = s."branchId" AND r.year = s.year
      AND r.section = s.section AND r.semester = s.semester
    WHERE s."tenantId" = mid_results."tenantId" AND s.id = mid_results."studentId"
      AND r."examType" = mid_results."examType" AND r.semester = mid_results.semester
  )`;
  // Keep an entire spreadsheet atomic without issuing a database round trip per cell.
  const queries = [];
  if (upserts.length) queries.push(prisma.$executeRaw`
    INSERT INTO mid_results (
      id, "tenantId", "studentId", "subjectId", semester, "examType",
      marks, absent, "maxMarks", grade, "gradePoints", "enteredById", source, "updatedAt"
    )
    SELECT r.id, ${tenantId}, r."studentId", r."subjectId", r.semester, r."examType",
      r.marks, r.absent, r."maxMarks", r.grade, r."gradePoints", r."enteredById", r.source, CURRENT_TIMESTAMP
    FROM jsonb_to_recordset(${JSON.stringify(upserts)}::jsonb) AS r (
      id text, "studentId" text, "subjectId" text, semester integer, "examType" text,
      marks double precision, absent boolean, "maxMarks" double precision, grade text, "gradePoints" double precision,
      "enteredById" text, source text
    )
    ORDER BY r."studentId", r."subjectId", r.semester, r."examType"
    ON CONFLICT ("tenantId", "studentId", "subjectId", semester, "examType") DO UPDATE SET
      marks = EXCLUDED.marks, absent = EXCLUDED.absent, "maxMarks" = EXCLUDED."maxMarks",
      grade = EXCLUDED.grade, "gradePoints" = EXCLUDED."gradePoints", "enteredById" = EXCLUDED."enteredById",
      source = EXCLUDED.source, "updatedAt" = EXCLUDED."updatedAt",
      status = CASE WHEN ${returnToDraft} THEN 'draft' ELSE mid_results.status END,
      "publishedAt" = CASE WHEN ${returnToDraft} THEN NULL ELSE mid_results."publishedAt" END,
      "publishedById" = CASE WHEN ${returnToDraft} THEN NULL ELSE mid_results."publishedById" END
  `);
  if (removals.length) queries.push(prisma.$executeRaw`
    DELETE FROM mid_results AS m
    USING jsonb_to_recordset(${JSON.stringify(removals)}::jsonb) AS r (
      "studentId" text, "subjectId" text, semester integer, "examType" text
    )
    WHERE m."tenantId" = ${tenantId} AND m."studentId" = r."studentId" AND m."subjectId" = r."subjectId"
      AND m.semester = r.semester AND m."examType" = r."examType"
      AND (NOT ${facultyEdit} OR m.status = 'draft')
  `);
  if (queries.length) await prisma.$transaction(queries);
}

async function publishClass(req, { branchId, year, semester, section, examType, publish }) {
  const tenantId = tenantOf(req);
  const student = { branchId, year, semester, ...(section ? { section } : {}) };
  return serializable(async (tx) => {
    const where = { tenantId, student, semester, examType, status: publish ? "draft" : "published" };
    if (!publish) {
      const updated = await tx.midResult.updateMany({ where, data: { status: "draft", publishedAt: null, publishedById: null } });
      return { changed: updated.count, students: [] };
    }
    const review = await publicationGate(tx, { tenantId, branchId, year, semester, section, examType }, req.examinationCell);
    const updated = await tx.midResult.updateManyAndReturn({
      where, data: { status: "published", publishedAt: new Date(), publishedById: String(req.user._id) },
      select: { studentId: true },
    });
    if (review) await tx.resultReview.update({ where: { id: review.id }, data: { state: "published" } });
    const ids = [...new Set(updated.map((row) => row.studentId))];
    if (!ids.length) return { changed: 0, students: [] };
    const [students, parents] = await Promise.all([
      tx.student.findMany({ where: { tenantId, id: { in: ids } }, select: { userId: true } }),
      tx.parentChild.findMany({ where: { tenantId, studentId: { in: ids } }, select: { parentId: true }, distinct: ["parentId"] }),
    ]);
    const title = `${examType} results published`;
    await tx.notification.createMany({ data: [
      ...students.map(({ userId }) => ({ id: newId(), tenantId, userId, title,
        message: `Your ${examType} results for semester ${semester} are now available.`, link: "/student/mid-results" })),
      ...parents.map(({ parentId }) => ({ id: newId(), tenantId, userId: parentId, title,
        message: `${examType} results for semester ${semester} are now available for your child.`, link: "/parent" })),
    ] });
    return { changed: updated.length, students: ids };
  });
}

module.exports = { studentView, facultyFor, assertHodOwnsBranch, buildAccess, classes, saveJobs, publishClass };
