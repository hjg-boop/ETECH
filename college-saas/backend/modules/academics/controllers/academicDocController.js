const asyncHandler = require("express-async-handler");

const { collegeIdentity } = require("../../../utils/collegeIdentity");
const { loadLogo } = require("../../../utils/receiptPdf");
const { buildHallTicketsPdf, buildReportCardPdf } = require("../../../utils/academicPdfs");
const { logActivity } = require("../../../utils/activity");

const fail = (res, code, msg) => {res.status(code);throw new Error(msg);};
const isId = (v) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
const pdf = (res, buffer, name) => {res.set({ "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}"` });res.send(buffer);};

const db = () => require("../../../services/db/prisma");
const pg = () => require("../../identity/services/credentials");
const tenantId = (req) => String(req.tenant._id);
const checkBranch = (req, branch) =>
require("../services/midResults").assertHodOwnsBranch(req, String(branch));

const loadStudent = (req, id) =>
pg().student(tenantId(req), { id: String(id) });

const classExamWhere = (req, entry) => ({ tenantId: tenantId(req), branchId: String(entry.branch), year: entry.year, semester: entry.semester });
async function examNamesFor(req, entry) {

  const rows = await db().exam.findMany({ where: classExamWhere(req, entry), select: { name: true }, distinct: ["name"] });
  return rows.map(({ name }) => name);
}

// Whose documents may this user download? student: own. parent: a linked child. admin: anyone. hod: own department.
const targetStudent = async (req, res) => {
  const role = req.user.role;
  if (role === "student") {
    const me = await pg().student(tenantId(req), { userId: String(req.user._id) });
    if (!me) fail(res, 404, "Student profile not found");
    return me;
  }
  const id = req.query.student;
  if (!isId(id)) fail(res, 400, "Choose a student");
  if (role === "parent") {
    const linked =
    await db().parentChild.findFirst({ where: { tenantId: tenantId(req), parentId: String(req.user._id), studentId: id }, select: { studentId: true } });

    if (!linked) fail(res, 403, "This student is not linked to your account");
    return loadStudent(req, id);
  }
  const s = await loadStudent(req, id);
  if (!s) fail(res, 404, "Student not found");
  if (role === "hod") await checkBranch(req, s.branch._id);
  return s;
};

const studentInfo = (s) => ({ name: s.user?.name || "", rollNumber: s.rollNumber, branch: s.branch?.name || "", year: s.year, semester: s.semester, section: s.section, fatherName: s.fatherName || "" });

const ticketFor = async (req, student, name, college, schedule) => {
  const entry = { branch: student.branch._id, year: student.year, semester: student.semester };
  const exams = schedule || (await
  db().exam.findMany({ where: { ...classExamWhere(req, entry), name }, include: { subject: true }, orderBy: { date: "asc" } }));

  if (exams.length === 0) return null;
  return {
    college, examName: name, student: studentInfo(student), photo: await loadLogo(student.user?.photo),
    exams: exams.map((e) => ({ subjectName: e.subject?.subjectName || "", subjectCode: e.subject?.subjectCode || "", date: e.date, time: e.time, room: e.room }))
  };
};

// @route GET /api/documents/options?student=   what this person can download
const options = asyncHandler(async (req, res) => {
  const s = await targetStudent(req, res);
  const [names, sems] = await Promise.all([
  examNamesFor(req, { branch: s.branch._id, year: s.year, semester: s.semester }),
  db().mark.findMany({
    where: { tenantId: tenantId(req), studentId: s.id }, select: { semester: true }, distinct: ["semester"]
  }).then((rows) => rows.map((row) => row.semester))]
  );
  res.json({ success: true, message: "Documents", data: { examNames: names.sort(), semesters: sems.sort((a, b) => a - b) } });
});

// @route GET /api/documents/hall-ticket?name=&student=
const hallTicket = asyncHandler(async (req, res) => {
  const s = await targetStudent(req, res);
  const name = String(req.query.name || "").trim();
  if (!name) fail(res, 400, "Choose an exam");
  const t = await ticketFor(req, s, name, await withLogo(await collegeIdentity()));
  if (!t) fail(res, 404, `No schedule has been published yet for "${name}".`);
  pdf(res, await buildHallTicketsPdf([t]), `hall-ticket-${s.rollNumber}.pdf`);
});

const withLogo = async (college) => ({ ...college, logo: await loadLogo(college.logo) });

// @route GET /api/documents/hall-tickets?branch&year&semester&section&name   (admin, hod) one PDF, one page per student
const classHallTickets = asyncHandler(async (req, res) => {
  const { branch, year, semester, section } = req.query;
  const name = String(req.query.name || "").trim();
  if (!isId(branch) || !year || !semester || !name) fail(res, 400, "branch, year, semester and exam are required");
  await checkBranch(req, branch);
  const filter = { branch, year: Number(year), semester: Number(semester), studentStatus: "active" };
  if (section) filter.section = String(section);
  const students =
  (await db().student.findMany({ where: { ...classExamWhere(req, filter), studentStatus: "active", ...(section ? { section: String(section) } : {}) },
    include: pg().students, orderBy: { rollNumber: "asc" }, take: 300 })).map(pg().studentShape);

  if (students.length === 0) fail(res, 404, "No students in this class");
  const college = await withLogo(await collegeIdentity());
  const schedule = await db().exam.findMany({
    where: { ...classExamWhere(req, filter), name }, include: { subject: true }, orderBy: { date: "asc" }
  });
  const tickets = [];
  for (const s of students) {
    // eslint-disable-next-line no-await-in-loop
    const t = await ticketFor(req, s, name, college, schedule);
    if (t) tickets.push(t);
  }
  if (tickets.length === 0) fail(res, 404, `No schedule has been published yet for "${name}".`);
  await logActivity(req, { action: `Printed ${tickets.length} hall tickets (${name})`, module: "exams" });
  pdf(res, await buildHallTicketsPdf(tickets), `hall-tickets-${name.replace(/\W+/g, "-")}.pdf`);
});

// @route GET /api/documents/exam-names?branch&year&semester   (admin, hod)
const examNames = asyncHandler(async (req, res) => {
  const { branch, year, semester } = req.query;
  if (!isId(branch) || !year || !semester) fail(res, 400, "branch, year and semester are required");
  await checkBranch(req, branch);
  const names = await examNamesFor(req, { branch, year: Number(year), semester: Number(semester) });
  res.json({ success: true, message: "Exam names", data: names.sort() });
});

// Credit-weighted grade point average; unknown credits count as 3 (same rule as the results page).
const gpa = (rows) => {
  const credits = rows.reduce((s, r) => s + r.credits, 0);
  return credits ? Math.round(rows.reduce((s, r) => s + r.credits * r.points, 0) / credits * 100) / 100 : null;
};

// @route GET /api/documents/report-card?semester=&student=
const reportCard = asyncHandler(async (req, res) => {
  const s = await targetStudent(req, res);
  const semester = Number(req.query.semester);
  if (!Number.isInteger(semester) || semester < 1 || semester > 24) fail(res, 400, "Choose a semester");
  const all =
  await db().mark.findMany({ where: { tenantId: tenantId(req), studentId: s.id }, include: { subject: true } });

  const toRow = (m) => ({ code: m.subject?.subjectCode || "", name: m.subject?.subjectName || "", credits: m.subject?.credits || 3, internal: m.internal, assignment: m.assignment, lab: m.lab, exam: m.examMarks, total: m.total, max: m.maxMarks, grade: m.grade, points: m.gradePoints || 0 });
  const rows = all.filter((m) => m.semester === semester).map(toRow).sort((a, b) => a.code.localeCompare(b.code));
  if (rows.length === 0) fail(res, 404, `No results have been entered for semester ${semester} yet.`);
  const sgpa = gpa(rows);
  const cgpa = gpa(all.filter((m) => m.semester <= semester).map(toRow));
  const college = await withLogo(await collegeIdentity());
  const buffer = await buildReportCardPdf({
    college, semester, student: studentInfo(s), photo: await loadLogo(s.user?.photo), rows,
    sgpa: sgpa ?? "-", cgpa: cgpa ?? "-", result: rows.some((r) => r.grade === "F") ? "FAIL" : "PASS"
  });
  pdf(res, buffer, `report-card-${s.rollNumber}-sem${semester}.pdf`);
});

module.exports = { options, hallTicket, classHallTickets, examNames, reportCard, gpa };
