const { Prisma } = require("@prisma/client");
const { reportPeriod } = require("../../data/services/reportPeriod");
const express = require("express");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { staffAccess, staffRoles } = require("../../../middleware/staffAccess");
const { fail, reply, serializable } = require("../services/operations");
const { day, today, instant, field, page, pageData, record } = require("../services/campusWorkflow");
const { gradeFor } = require("../../../utils/teachingRules");
const router = express.Router();
const examCell = staffAccess("examination_cell");
const placement = staffAccess("placement_officer");
const maintenance = staffAccess("maintenance_support");
const hr = staffAccess("hr_manager");
const student = authorize("student");
const staff = authorize(...staffRoles);
const handle = (fn) => asyncHandler(async (req, res) => fn(req, res, req.user.tenantId));
const activeStudent = (db, req, tenantId) => db.student.findFirst({
  where: { tenantId, userId: req.user.id, studentStatus: "active" },
  select: { id: true, branchId: true, year: true, semester: true },
});
const examSummary = { select: { id: true, name: true, date: true, registrationDeadline: true } };
router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "This area is unavailable in support mode"));
  next();
});

router.put("/exams/:id/registration", examCell, handle(async (req, res, tenantId) => {
  const value = req.body?.deadline;
  const deadline = value === null ? null : day(value, "registration deadline");
  const row = await serializable(async (tx) => {
    const exam = await tx.exam.findFirst({ where: { tenantId, id: req.params.id } });
    if (!exam) throw fail(404, "Exam not found");
    if (deadline && (deadline < today() || deadline > exam.date)) throw fail(400, "Deadline must be between today and the exam date");
    const updated = await tx.exam.update({ where: { tenantId_id: { tenantId, id: exam.id } }, data: { registrationDeadline: deadline } });
    await record(tx, req, "Exam", exam.id, deadline ? "Set exam registration deadline" : "Closed exam registration");
    return updated;
  });
  reply(res, "Registration settings saved", row);
}));

router.get("/exams/:id/registrations", examCell, handle(async (req, res, tenantId) => {
  const rows = await prisma.examRegistration.findMany({
    where: { tenantId, examId: req.params.id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...page(req),
    include: { student: { select: { rollNumber: true, user: { select: { name: true } } } } },
  });
  reply(res, "Exam registrations", pageData(rows));
}));

router.get("/registrations/mine", student, handle(async (req, res, tenantId) => {
  const profile = await activeStudent(prisma, req, tenantId);
  if (!profile) return reply(res, "Exam registrations", pageData([]));
  const { id: studentId, ...group } = profile;
  const rows = await prisma.exam.findMany({
    where: { tenantId, OR: [{ ...group, date: { gte: today() }, registrationDeadline: { gte: today() } }, { registrations: { some: { studentId } } }] },
    ...examSummary, orderBy: [{ date: "asc" }, { id: "asc" }], ...page(req),
    select: { ...examSummary.select, registrations: { where: { studentId }, select: { id: true } } },
  });
  reply(res, "Exam registrations", pageData(rows));
}));

router.post("/exams/:id/register", student, handle(async (req, res, tenantId) => {
  const row = await serializable(async (tx) => {
    const profile = await activeStudent(tx, req, tenantId);
    if (!profile) throw fail(403, "An active student account is required");
    const { id: studentId, ...group } = profile;
    const examId = req.params.id;
    const key = { tenantId, studentId, examId };
    const where = { tenantId_examId_studentId: key };
    const previous = await tx.examRegistration.findUnique({ where });
    if (previous) return previous;
    if (!await tx.exam.findFirst({ where: { tenantId, id: examId, ...group, date: { gte: today() }, registrationDeadline: { gte: today() } }, select: { id: true } })) {
      throw fail(409, "Registration is closed or this exam is outside your class");
    }
    return tx.examRegistration.upsert({ where, create: { id: newId(), ...key }, update: {} });
  });
  reply(res, "Registered for exam", row, 201);
}));

const markFields = { select: { id: true, semester: true, total: true, maxMarks: true, status: true,
  subject: { select: { subjectName: true } } } };
router.get("/revaluations/mine", student, handle(async (req, res, tenantId) => {
  const rows = await prisma.mark.findMany({
    where: { tenantId, student: { userId: req.user.id }, OR: [{ status: "published" }, { revaluations: { some: {} } }] },
    orderBy: [{ semester: "desc" }, { id: "asc" }], ...page(req),
    select: { ...markFields.select, revaluations: { orderBy: { createdAt: "desc" }, take: 1,
      select: { decision: true, note: true, markVersion: true } }, updatedAt: true },
  });
  reply(res, "Revaluation options", pageData(rows.map((row) => ({
    ...row, total: row.status === "published" ? row.total : null, maxMarks: row.status === "published" ? row.maxMarks : null,
  }))));
}));

router.post("/revaluations/:markId", student, handle(async (req, res, tenantId) => {
  const reason = field(req.body?.reason, "reason for revaluation", 1000);
  const row = await serializable(async (tx) => {
    const mark = await tx.mark.findFirst({ where: { tenantId, id: req.params.markId, status: "published", student: { userId: req.user.id } },
      select: { id: true, updatedAt: true } });
    if (!mark) throw fail(404, "Published mark not found");
    const key = { tenantId, markId: mark.id, markVersion: mark.updatedAt };
    return tx.examRevaluation.upsert({ where: { tenantId_markId_markVersion: key },
      create: { id: newId(), ...key, reason }, update: {} });
  });
  reply(res, "Revaluation request recorded", row, 201);
}));

router.get("/revaluations", examCell, handle(async (req, res, tenantId) => {
  const rows = await prisma.examRevaluation.findMany({
    where: { tenantId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...page(req),
    include: { mark: { select: { ...markFields.select, examMarks: true, student: { select: { rollNumber: true } } } } },
  });
  reply(res, "Revaluation requests", pageData(rows));
}));

router.patch("/revaluations/:id", examCell, handle(async (req, res, tenantId) => {
  const { decision, note, examMarks } = req.body || {};
  if (!["unchanged", "revised", "declined"].includes(decision)) throw fail(400, "Choose a valid outcome");
  const reason = field(note, "a decision note", 1000);
  await serializable(async (tx) => {
    const where = { tenantId, id: req.params.id, decision: "pending" };
    const request = await tx.examRevaluation.findFirst({ where, include: { mark: true } });
    if (!request) throw fail(404, "Pending revaluation not found");
    const mark = request.mark;
    if (decision === "revised") {
      if (mark.status !== "published" || mark.updatedAt.getTime() !== request.markVersion.getTime()) throw fail(409, "The result changed since the request");
      const total = mark.internal + mark.assignment + mark.lab + examMarks;
      if (typeof examMarks !== "number" || !Number.isFinite(examMarks) || examMarks < 0 || total > mark.maxMarks || examMarks === mark.examMarks) {
        throw fail(400, "Enter a different exam score within the allowed total");
      }
      const grade = gradeFor(total, mark.maxMarks);
      await tx.mark.update({ where: { tenantId_id: { tenantId, id: mark.id } },
        data: { examMarks, total, grade: grade.grade, gradePoints: grade.points, status: "draft", enteredById: req.user.id } });
    }
    await tx.examRevaluation.updateMany({ where, data: { decision, note: reason } });
    await record(tx, req, "ExamRevaluation", request.id, `Revaluation decided: ${decision}`);
  });
  reply(res, "Decision saved", {});
}));

router.get("/training/mine", student, handle(async (req, res, tenantId) => {
  const rows = await prisma.placementTraining.findMany({
    where: { tenantId, OR: [{ startsAt: { gt: new Date() } }, { enrollments: { some: { userId: req.user.id } } }] },
    orderBy: [{ startsAt: "desc" }, { id: "desc" }], ...page(req),
    include: { _count: { select: { enrollments: true } },
      enrollments: { where: { userId: req.user.id }, select: { id: true, attended: true } } },
  });
  reply(res, "Placement training", pageData(rows));
}));

router.get("/training", placement, handle(async (req, res, tenantId) => {
  const rows = await prisma.placementTraining.findMany({ where: { tenantId },
    orderBy: [{ startsAt: "desc" }, { id: "desc" }], ...page(req), include: { _count: { select: { enrollments: true } } } });
  reply(res, "Training sessions", pageData(rows));
}));

router.post("/training", placement, handle(async (req, res, tenantId) => {
  const { title, details, location, startsAt, capacity } = req.body || {};
  const start = instant(startsAt, "session date and time");
  if (start <= new Date() || !Number.isInteger(capacity) || capacity < 1 || capacity > 5000) throw fail(400, "Choose a future time and capacity from 1 to 5000");
  const row = await prisma.placementTraining.create({ data: { id: newId(), tenantId,
    title: field(title, "session title", 120), details: field(details, "session details", 1000),
    location: field(location, "location", 120), startsAt: start, capacity } });
  reply(res, "Training session scheduled", row, 201);
}));

router.post("/training/:id/enroll", student, handle(async (req, res, tenantId) => {
  const row = await serializable(async (tx) => {
    if (!await activeStudent(tx, req, tenantId)) throw fail(403, "An active student account is required");
    const key = { tenantId, sessionId: req.params.id, userId: req.user.id };
    const where = { tenantId_sessionId_userId: key };
    const prior = await tx.placementTrainingEnrollment.findUnique({ where });
    if (prior) return prior;
    const session = await tx.placementTraining.findFirst({ where: { tenantId, id: key.sessionId, startsAt: { gt: new Date() } },
      include: { _count: { select: { enrollments: true } } } });
    if (!session || session._count.enrollments >= session.capacity) throw fail(409, "The session has started, is full, or is unavailable");
    return tx.placementTrainingEnrollment.upsert({ where, create: { id: newId(), ...key }, update: {} });
  });
  reply(res, "Training enrollment confirmed", row, 201);
}));

router.get("/training/:id/roster", placement, handle(async (req, res, tenantId) => {
  const rows = await prisma.placementTrainingEnrollment.findMany({ where: { tenantId, sessionId: req.params.id },
    orderBy: { id: "asc" }, ...page(req), include: { user: { select: { name: true, student: { select: { rollNumber: true } } } } } });
  reply(res, "Training roster", pageData(rows));
}));

router.patch("/training/:id/roster/:enrollmentId", placement, handle(async (req, res, tenantId) => {
  const { attended } = req.body || {};
  if (typeof attended !== "boolean") throw fail(400, "Choose present or absent");
  const { count } = await prisma.placementTrainingEnrollment.updateMany({
    where: { tenantId, id: req.params.enrollmentId, sessionId: req.params.id, session: { startsAt: { lte: new Date() } } }, data: { attended },
  });
  if (!count) throw fail(409, "Enrollment unavailable or session has not started");
  reply(res, "Training attendance recorded", {});
}));

const placementOutcomes = new Set(["seeking", "internship", "placed", "higher_studies", "entrepreneurship", "not_seeking"]);
const outcomeInclude = { student: { select: { rollNumber: true, admissionYear: true, year: true, semester: true,
  user: { select: { name: true, email: true } }, branch: { select: { code: true, name: true } } } } };
function parseOutcome(body) {
  const outcome = String(body.outcome || "");
  if (!placementOutcomes.has(outcome)) throw fail(400, "Choose a valid placement or career outcome");
  const graduationYear = Number(body.graduationYear);
  if (!Number.isInteger(graduationYear) || graduationYear < 2000 || graduationYear > 2200) throw fail(400, "Choose a valid graduation year");
  const annualPackage = body.annualPackage === "" || body.annualPackage == null ? null : Number(body.annualPackage);
  if (annualPackage !== null && (!Number.isFinite(annualPackage) || annualPackage < 0 || annualPackage > 100000000)) throw fail(400, "Enter a valid annual package in INR");
  return {
    graduationYear, outcome,
    organization: body.organization ? field(body.organization, "company or institution", 160) : null,
    jobTitle: body.jobTitle ? field(body.jobTitle, "job title", 120) : null,
    industry: body.industry ? field(body.industry, "industry", 100) : null,
    annualPackage,
    outcomeDate: body.outcomeDate ? day(body.outcomeDate, "outcome date") : null,
    studyInstitution: body.studyInstitution ? field(body.studyInstitution, "higher-study institution", 160) : null,
  };
}

router.get("/placement-outcomes/mine", authorize("student"), handle(async (req, res, tenantId) => {
  const student = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id }, select: { id: true } });
  if (!student) throw fail(404, "Student profile not found");
  const rows = await prisma.placementOutcome.findMany({ where: { tenantId, studentId: student.id }, orderBy: { graduationYear: "desc" } });
  reply(res, "My placement outcomes", rows);
}));

router.put("/placement-outcomes/mine", authorize("student"), handle(async (req, res, tenantId) => {
  const student = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id }, select: { id: true } });
  if (!student) throw fail(404, "Student profile not found");
  const values = parseOutcome(req.body || {});
  const row = await serializable(async (tx) => {
    const saved = await tx.placementOutcome.upsert({ where: { tenantId_studentId_graduationYear: {
      tenantId, studentId: student.id, graduationYear: values.graduationYear,
    } }, create: { id: newId(), tenantId, studentId: student.id, ...values }, update: {
      ...values, verifiedAt: null, verifiedById: null,
    } });
    await record(tx, req, "PlacementOutcome", saved.id, "Submitted own placement outcome");
    return saved;
  });
  reply(res, "Placement outcome submitted for verification", row);
}));

router.get("/placement-outcomes", placement, handle(async (req, res, tenantId) => {
  const year = req.query.graduationYear == null ? undefined : Number(req.query.graduationYear);
  if (year !== undefined && (!Number.isInteger(year) || year < 2000 || year > 2200)) throw fail(400, "Choose a valid graduation year");
  const outcome = req.query.outcome ? String(req.query.outcome) : undefined;
  if (outcome && !placementOutcomes.has(outcome)) throw fail(400, "Choose a valid outcome filter");
  const rows = await prisma.placementOutcome.findMany({ where: { tenantId, ...(year && { graduationYear: year }), ...(outcome && { outcome }) },
    include: outcomeInclude, orderBy: [{ graduationYear: "desc" }, { updatedAt: "desc" }], ...page(req) });
  const summary = await prisma.placementOutcome.groupBy({ by: ["outcome"], where: { tenantId, verifiedAt: { not: null }, ...(year && { graduationYear: year }) },
    _count: { _all: true }, _avg: { annualPackage: true } });
  reply(res, "Placement outcome records", { ...pageData(rows), summary });
}));

router.put("/placement-outcomes", placement, handle(async (req, res, tenantId) => {
  const studentId = field(req.body?.studentId, "student", 24);
  const student = await prisma.student.findFirst({ where: { tenantId, id: studentId }, select: { id: true } });
  if (!student) throw fail(404, "Student not found in this college");
  const values = parseOutcome(req.body || {});
  const row = await serializable(async (tx) => {
    const saved = await tx.placementOutcome.upsert({ where: { tenantId_studentId_graduationYear: {
      tenantId, studentId, graduationYear: values.graduationYear,
    } }, create: { id: newId(), tenantId, studentId, ...values }, update: { ...values, verifiedAt: null, verifiedById: null }, include: outcomeInclude });
    await record(tx, req, "PlacementOutcome", saved.id, "Updated placement outcome");
    return saved;
  });
  reply(res, "Placement outcome saved", row);
}));

router.patch("/placement-outcomes/:id/verify", placement, handle(async (req, res, tenantId) => {
  const row = await serializable(async (tx) => {
    const result = await tx.placementOutcome.updateMany({ where: { tenantId, id: req.params.id },
      data: { verifiedAt: new Date(), verifiedById: req.user.id } });
    if (!result.count) throw fail(404, "Placement outcome not found");
    const saved = await tx.placementOutcome.findFirst({ where: { tenantId, id: req.params.id }, include: outcomeInclude });
    await record(tx, req, "PlacementOutcome", req.params.id, "Verified placement outcome");
    return saved;
  });
  reply(res, "Outcome verified", row);
}));

router.get("/placement-analytics", placement, handle(async (req, res, tenantId) => {
  const period = reportPeriod(req.query, Prisma.sql`a."createdAt"`);
  const rows = await prisma.$queryRaw`
    SELECT b.id, b.code, COUNT(DISTINCT s.id)::int AS "activeStudents",
      COUNT(DISTINCT a."applicantId")::int AS applicants, COUNT(a.id)::int AS applications,
      COUNT(DISTINCT a."applicantId") FILTER (WHERE a.state = 'selected')::int AS selected,
      COUNT(DISTINCT a."applicantId") FILTER (WHERE a."offerDecision" = 'accepted')::int AS "acceptedOffers",
      COUNT(a.id) FILTER (WHERE a."offerDecision" = 'accepted' AND pd.kind = 'job')::int AS "acceptedJobCount",
      COUNT(a."annualPackage") FILTER (WHERE a."offerDecision" = 'accepted' AND pd.kind = 'job')::int AS "reportedPackages",
      MAX(a."annualPackage") FILTER (WHERE a."offerDecision" = 'accepted' AND pd.kind = 'job') AS "highestPackage",
      ROUND(AVG(a."annualPackage") FILTER (WHERE a."offerDecision" = 'accepted' AND pd.kind = 'job'), 2) AS "averagePackage"
    FROM branches b LEFT JOIN students s ON s."tenantId" = b."tenantId" AND s."branchId" = b.id AND s."studentStatus" = 'active'
    LEFT JOIN placement_applications a ON a."tenantId" = s."tenantId" AND a."applicantId" = s."userId" ${period}
    LEFT JOIN placement_drives pd ON pd."tenantId" = a."tenantId" AND pd.id = a."driveId"
    WHERE b."tenantId" = ${tenantId} GROUP BY b.id, b.code ORDER BY b.code
  `;
  reply(res, "Placement funnel by branch", rows);
}));

router.get("/maintenance-plans", maintenance, handle(async (req, res, tenantId) => {
  const rows = await prisma.preventiveMaintenance.findMany({ where: { tenantId },
    orderBy: [{ finishedAt: { sort: "desc", nulls: "first" } }, { due: "asc" }, { id: "asc" }], ...page(req),
    include: { asset: { select: { code: true, name: true, retiredAt: true } } } });
  reply(res, "Preventive maintenance schedule", pageData(rows));
}));

router.post("/maintenance-plans", maintenance, handle(async (req, res, tenantId) => {
  const { assetId, due, everyDays, instructions } = req.body || {};
  if (everyDays != null && (!Number.isInteger(everyDays) || everyDays < 1 || everyDays > 730)) throw fail(400, "Choose a recurrence from 1 to 730 days");
  const row = await serializable(async (tx) => {
    if (typeof assetId !== "string" || !await tx.campusAsset.findFirst({ where: { tenantId, id: assetId, retiredAt: null }, select: { id: true } })) {
      throw fail(404, "Active asset not found");
    }
    return tx.preventiveMaintenance.create({ data: { id: newId(), tenantId, assetId, due: day(due, "due date"),
      everyDays, instructions: field(instructions, "maintenance instructions", 1000) } });
  });
  reply(res, "Maintenance scheduled", row, 201);
}));

router.post("/maintenance-plans/:id/complete", maintenance, handle(async (req, res, tenantId) => {
  const note = field(req.body?.note, "completion note", 1000);
  await serializable(async (tx) => {
    const where = { tenantId, id: req.params.id, finishedAt: null };
    const plan = await tx.preventiveMaintenance.findFirst({ where, include: { asset: { select: { retiredAt: true } } } });
    if (!plan) throw fail(409, "Maintenance visit is unavailable or already completed");
    await tx.preventiveMaintenance.updateMany({ where, data: { finishedAt: new Date(), completionNote: note } });
    await tx.assetEvent.create({ data: { id: newId(), tenantId, assetId: plan.assetId, action: "maintenance", actorName: req.user.name, details: note } });
    if (plan.everyDays && !plan.asset.retiredAt) await tx.preventiveMaintenance.create({ data: {
      id: newId(), tenantId, assetId: plan.assetId, instructions: plan.instructions, everyDays: plan.everyDays,
      due: new Date(Math.max(today().getTime(), plan.due.getTime()) + plan.everyDays * 86400000),
    } });
  });
  reply(res, "Maintenance completed", {});
}));

router.get("/shifts/mine", staff, handle(async (req, res, tenantId) => {
  const rows = await prisma.staffShift.findMany({ where: { tenantId, userId: req.user.id, day: { gte: today() } },
    orderBy: [{ day: "asc" }, { id: "asc" }], ...page(req) });
  reply(res, "My upcoming shifts", pageData(rows));
}));

router.get("/shifts", hr, handle(async (req, res, tenantId) => {
  const selected = req.query.day ? day(req.query.day, "shift date") : today();
  const rows = await prisma.staffShift.findMany({ where: { tenantId, day: selected },
    orderBy: [{ startTime: "asc" }, { id: "asc" }], ...page(req), include: { user: { select: { name: true } } } });
  reply(res, "Shift roster", pageData(rows));
}));

router.put("/shifts", hr, handle(async (req, res, tenantId) => {
  const { userId, day: date, startTime, endTime } = req.body || {};
  const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (typeof startTime !== "string" || typeof endTime !== "string" || !clock.test(startTime) || !clock.test(endTime) || startTime >= endTime) {
    throw fail(400, "Choose a same-day shift with an end time after its start");
  }
  const key = { tenantId, userId, day: day(date, "shift date") };
  if (key.day < today()) throw fail(400, "Choose today or a future date");
  const row = await serializable(async (tx) => {
    if (typeof userId !== "string" || !await tx.user.findFirst({ where: { tenantId, id: userId, role: {in:staffRoles}, status: "active" }, select: { id: true } })) {
      throw fail(404, "Active employee not found");
    }
    const times = { startTime, endTime };
    const shift = await tx.staffShift.upsert({ where: { tenantId_userId_day: key },
      create: { id: newId(), ...key, ...times }, update: times });
    await record(tx, req, "StaffShift", shift.id, "Saved shift assignment");
    return shift;
  });
  reply(res, "Shift saved", row);
}));

module.exports = router;
