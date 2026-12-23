const asyncHandler = require("express-async-handler");
const XLSX = require("xlsx");
const prisma = require("../../../services/db/prisma");
const { tenantOf } = require("../../operations/services/operations");
const { studentView, facultyFor, assertHodOwnsBranch, buildAccess, classes, saveJobs, publishClass } = require("../services/midResults");
const { audit } = require("../../data/services/audit");
const { parseExam, parseMax, buildWrite, formatMemo } = require("../../../utils/midResultPresentation");
const { parseMidSheet } = require("../../../utils/midResultSheet");
const { notifyParents } = require("../../../services/messaging");
const { tenantUrl } = require("../../../utils/tenantUrl");

const isId = (value) => typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);
const fail = (res, code, msg) => {res.status(code);throw new Error(msg);};

const listClasses = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const combos = (await classes(req)).map((row) => ({ ...row, branch: row.branchId }));
  const branches = await prisma.branch.findMany({
    where: { tenantId, id: { in: [...new Set(combos.map((row) => row.branch))] } },
    select: { id: true, name: true, code: true }
  });
  const byId = Object.fromEntries(branches.map((row) => [row.id, { ...row, _id: row.id }]));
  const items = combos.
  filter((c) => byId[String(c.branch)]).
  map((c) => ({ branch: byId[String(c.branch)], year: c.year, semester: c.semester, section: c.section })).
  sort((a, b) => a.branch.code.localeCompare(b.branch.code) || a.year - b.year || a.semester - b.semester || String(a.section).localeCompare(String(b.section)));
  res.json({ success: true, message: "Classes", data: items });
});

// Shared by sheet + template: the class's students and the subjects this user may enter.
const loadClass = async (req, res) => {
  const { branch, year, semester, section } = req.query;
  if (!isId(branch) || !year || !semester) fail(res, 400, "branch, year and semester are required");
  await assertHodOwnsBranch(req, branch);
  const access = await buildAccess(req);

  const tenantId = tenantOf(req);
  const classYear = Number(year);
  const term = Number(semester);
  if (!Number.isInteger(classYear) || classYear < 1 || classYear > 5) fail(res, 400, "Invalid year");
  const where = { tenantId, branchId: branch, year: classYear, semester: term };
  if (req.user.role === "faculty" && !req.examinationCell && !section) fail(res, 400, "Choose a section");
  const students = (await prisma.student.findMany({
    where: { ...where, ...(section ? { section: String(section) } : {}) },
    include: { user: { select: { name: true } } }, orderBy: { rollNumber: "asc" }
  })).map(studentView);
  const allSubjects = await prisma.subject.findMany({ where, orderBy: { subjectCode: "asc" } });
  const subjects = [];
  for (const subject of allSubjects) {
    if (await access.can({ branch, year: classYear, section: section || undefined }, subject.id, term)) subjects.push({ ...subject, _id: subject.id });
  }
  return { students, subjects };
};

// @route GET /api/mid-results/sheet?branch&year&semester&section&examType
const getSheet = asyncHandler(async (req, res) => {
  const { semester, examType } = parseExam(res, req.query);
  const { students, subjects } = await loadClass(req, res);
  const results = await prisma.midResult.findMany({ where: {
      tenantId: tenantOf(req), studentId: { in: students.map((s) => s._id) }, semester, examType,
      subjectId: { in: subjects.map((s) => s._id) }
    } });
  const cells = {};
  results.forEach((r) => {
    (cells[r.studentId] ||= {})[r.subjectId] = { marks: r.marks, absent: r.absent, maxMarks: r.maxMarks, grade: r.grade, gradePoints: r.gradePoints, status: r.status || "published" };
  });
  res.json({
    success: true,
    message: "Mid results sheet",
    data: {
      subjects: subjects.map((s) => ({ _id: s._id, subjectCode: s.subjectCode, subjectName: s.subjectName })),
      students: students.map((s) => ({ _id: s._id, rollNumber: s.rollNumber, name: s.user?.name || "", section: s.section })),
      cells,
      maxMarks: results[0]?.maxMarks ?? null,
      statusCounts: {
        draft: results.filter((r) => r.status === "draft").length,
        published: results.filter((r) => r.status !== "draft").length
      }
    }
  });
});

// @route GET /api/mid-results/template?branch&year&semester&section&examType  -> .xlsx pre-filled with the class
const getTemplate = asyncHandler(async (req, res) => {
  const { semester, examType } = parseExam(res, req.query);
  const { students, subjects } = await loadClass(req, res);
  if (subjects.length === 0) fail(res, 400, "There are no subjects you can enter marks for in this class");

  const aoa = [["RollNumber", "Name", ...subjects.map((s) => s.subjectCode)], ...students.map((s) => [s.rollNumber, s.user?.name || "", ...subjects.map(() => "")])];
  const help = [
  [`${examType} results - Semester ${semester}`],
  [""],
  ["How to fill this sheet"],
  ["1. Type each student's marks under the subject code. Leave a cell empty to keep the existing value."],
  ["2. Type AB for an absent student."],
  ["3. Do not change the RollNumber column or the subject codes in the first row."],
  ["4. Upload the file on the Mid Results page, entering the same Exam and the Maximum marks."],
  [""],
  ["Subjects in this sheet"],
  ...subjects.map((s) => [s.subjectCode, s.subjectName])];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "Marks");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(help), "How to fill");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  res.set({ "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="mid-results-template.xlsx"` });
  res.send(buf);
});

// @route POST /api/mid-results/upload   multipart: file, semester, examType, maxMarks
const uploadResults = asyncHandler(async (req, res) => {
  if (!req.file) fail(res, 400, "Please upload a .xlsx, .xls or .csv file");
  const { semester, examType } = parseExam(res, req.body);
  const maxMarks = parseMax(res, req.body.maxMarks);
  const access = await buildAccess(req);

  let aoa;
  try {
    const wb = XLSX.read(req.file.buffer, { type: "buffer" });
    aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: true });
  } catch {
    return fail(res, 400, "That file could not be read. Upload the Excel template without changing its format.");
  }
  const parsed = parseMidSheet(aoa);
  if (parsed.errors.length) fail(res, 400, parsed.errors[0]);

  const rolls = [...new Set(parsed.rows.map((r) => r.roll).filter(Boolean))];
  const tenantId = tenantOf(req);
  const students = (await prisma.student.findMany({ where: { tenantId, rollNumber: { in: rolls } } })).map(studentView);
  const byRoll = new Map(students.map((s) => [s.rollNumber, s]));
  const subjectCache = new Map();
  const findSubject = async (branch, header) => {
    const key = `${branch}|${header.toUpperCase()}`;
    if (!subjectCache.has(key)) {
      subjectCache.set(key, await prisma.subject.findFirst({ where: {
          tenantId, branchId: branch, semester, OR: [
          { subjectCode: header.toUpperCase() }, { subjectName: { equals: header, mode: "insensitive" } }]

        } }));
    }
    return subjectCache.get(key);
  };

  const rejected = [];
  const reject = (row, roll, subject, reason) => rejected.push({ row, roll: roll || "(missing)", subject: subject || "", reason });
  const jobs = [];
  let cellCount = 0;

  for (const r of parsed.rows) {
    const student = byRoll.get(r.roll);
    if (!r.roll) {reject(r.rowNumber, "", "", "Missing roll number");continue;}
    if (!student) {reject(r.rowNumber, r.roll, "", "No student with this roll number");continue;}
    for (const cell of r.cells) {
      cellCount += 1;
      if (cell.error) {reject(r.rowNumber, r.roll, cell.header, cell.error);continue;}
      if (!cell.absent && (!Number.isFinite(cell.marks) || cell.marks < 0 || cell.marks > maxMarks)) {reject(r.rowNumber, r.roll, cell.header, `Marks must be between 0 and ${maxMarks}`);continue;}
      // eslint-disable-next-line no-await-in-loop
      const subject = await findSubject(student.branch, cell.header);
      if (!subject) {reject(r.rowNumber, r.roll, cell.header, `Subject "${cell.header}" was not found for this student's branch in semester ${semester}`);continue;}
      // eslint-disable-next-line no-await-in-loop
      if (!(await access.can(student, subject.id, semester))) {reject(r.rowNumber, r.roll, cell.header, "You are not allowed to enter results for this subject/class");continue;}
      jobs.push({ key: { student: student._id, subject: subject.id, semester, examType }, value: { marks: cell.marks, absent: Boolean(cell.absent), maxMarks } });
    }
  }

  await saveJobs(req, jobs, "upload", buildWrite);
  await audit(req, tenantOf(req), { action: `Uploaded ${examType} results (semester ${semester})`, module: "marks" });
  res.json({
    success: true,
    message: `Saved ${jobs.length} of ${cellCount} marks`,
    data: { total: cellCount, saved: jobs.length, rejectedCount: rejected.length, rejected: rejected.slice(0, 200) }
  });
});

// @route PUT /api/mid-results   { semester, examType, maxMarks, entries: [{ student, subject, marks, absent }] }
// Manual edit from the sheet. marks null/"" (and not absent) removes that result.
const saveEntries = asyncHandler(async (req, res) => {
  const { semester, examType } = parseExam(res, req.body);
  const maxMarks = parseMax(res, req.body.maxMarks);
  const entries = Array.isArray(req.body.entries) ? req.body.entries : [];
  if (entries.some((entry) => !entry || typeof entry !== "object")) fail(res, 400, "Invalid entry");
  if (entries.length === 0 || entries.length > 1000) fail(res, 400, "Send between 1 and 1000 entries");
  const access = await buildAccess(req);

  const ids = [...new Set(entries.map((e) => e.student).filter(isId))];
  const tenantId = tenantOf(req);
  const [studentRows, subjects] = await Promise.all([
  prisma.student.findMany({ where: { tenantId, id: { in: ids } } }),
  prisma.subject.findMany({ where: { tenantId, id: { in: [...new Set(entries.map((e) => e.subject).filter(isId))] } } })]
  );
  const students = studentRows.map(studentView);
  const bySubject = new Map(subjects.map((row) => [row.id, row]));
  const byId = new Map(students.map((s) => [String(s._id), s]));

  const rejected = [];
  const jobs = [];
  for (const [i, e] of entries.entries()) {
    const student = byId.get(String(e.student));
    if (!student || !isId(e.subject)) {rejected.push({ index: i, reason: "Unknown student or subject" });continue;}
    const subject = bySubject.get(e.subject);
    if (!subject || subject.branchId !== student.branch || subject.semester !== semester) {rejected.push({ index: i, reason: "Subject does not belong to this student's branch" });continue;}
    if (!(await access.can(student, subject.id, semester))) {rejected.push({ index: i, reason: "Not allowed for this class" });continue;} // eslint-disable-line no-await-in-loop
    const key = { student: student._id, subject: subject.id, semester, examType };
    const empty = e.marks === null || e.marks === "" || e.marks === undefined;
    if (e.absent) {jobs.push({ key, value: { marks: null, absent: true, maxMarks } });continue;}
    if (empty) {jobs.push({ key, remove: true });continue;}
    const marks = Number(e.marks);
    if (!Number.isFinite(marks) || marks < 0 || marks > maxMarks) {rejected.push({ index: i, reason: `Marks must be between 0 and ${maxMarks}` });continue;}
    jobs.push({ key, value: { marks, absent: false, maxMarks } });
  }
  await saveJobs(req, jobs, "manual", buildWrite);
  await audit(req, tenantOf(req), { action: `Edited ${examType} results (semester ${semester})`, module: "marks" });
  res.json({ success: true, message: `Saved ${jobs.length} change${jobs.length === 1 ? "" : "s"}`, data: { saved: jobs.length, rejected } });
});

// @desc  Publish (or take back) a whole class's results for one exam. Publishing is what makes them visible to
//        students and parents, and is when they are told. HOD (own department) and admin only.
// @route POST /api/mid-results/publish   { branch, year, semester, section?, examType, publish }
const publishResults = asyncHandler(async (req, res) => {
  const { branch, year, section } = req.body || {};
  const { semester, examType } = parseExam(res, req.body || {});
  if (!isId(branch) || !year) fail(res, 400, "branch and year are required");
  await assertHodOwnsBranch(req, branch);
  const publish = req.body.publish !== false;

  const tenantId = tenantOf(req);
  if (!Number.isInteger(Number(year)) || Number(year) < 1 || Number(year) > 5) fail(res, 400, "Invalid year");
  const result = await publishClass(req, { branchId: branch, year: Number(year), semester, section, examType, publish });
  const notified = { students: result.students.length, parents: null };
  if (result.students.length) {
    notified.parents = await notifyParents({
      studentIds: result.students, kind: "result", event: "mid-results-published",
      build: (kids) => `${req.tenant.name}: ${examType} results for ${kids.map((k) => k.user?.name || k.rollNumber).join(" & ")} are published. View: ${tenantUrl(req.tenant, "/login")}`
    }).catch(() => ({ failed: true }));
  }
  await audit(req, tenantId, { action: `${publish ? "Published" : "Unpublished"} ${examType} results (semester ${semester})`, module: "marks" });
  res.json({ success: true, message: publish ? `Published ${result.changed} results` : `${result.changed} results taken back to draft`,
    data: publish ? { changed: result.changed, notified } : { changed: result.changed } });
});

const loadStudent = (tenantId, where) => prisma.student.findFirst({
  where: { tenantId, ...where },
  include: { user: { select: { name: true } }, branch: { select: { id: true, name: true } } }
});

async function buildMemo(tenantId, studentId, semester, examType, { includeDrafts = false, filterSubject } = {}) {
  const student = await loadStudent(tenantId, { id: studentId });
  if (!student) return null;
  let rows = await prisma.midResult.findMany({
    where: { tenantId, studentId, semester, examType, ...(!includeDrafts ? { status: "published" } : {}) },
    include: { subject: { select: { id: true, subjectCode: true, subjectName: true } } }
  });
  if (filterSubject) rows = (await Promise.all(rows.map(async (row) => (await filterSubject(row.subjectId, student)) ? row : null))).filter(Boolean);
  return formatMemo(student, semester, examType, rows, includeDrafts);
}

const available = (tenantId, studentId) => prisma.midResult.findMany({
  where: { tenantId, studentId, status: "published" },
  select: { semester: true, examType: true },
  distinct: ["semester", "examType"], orderBy: [{ semester: "desc" }, { examType: "desc" }]
});

const myAvailable = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const student = await loadStudent(tenantId, { userId: String(req.user._id) });
  res.json({ success: true, message: "Available", data: student ? await available(tenantId, student.id) : [] });
});

const myMemo = asyncHandler(async (req, res) => {
  const { semester, examType } = parseExam(res, req.query);
  const tenantId = tenantOf(req);
  const student = await loadStudent(tenantId, { userId: String(req.user._id) });
  if (!student) fail(res, 404, "Student profile not found");
  res.json({ success: true, message: "Memo", data: await buildMemo(tenantId, student.id, semester, examType) });
});

const studentMemo = asyncHandler(async (req, res) => {
  if (!isId(req.params.studentId)) fail(res, 400, "Invalid student");
  const { semester, examType } = parseExam(res, req.query);
  const tenantId = tenantOf(req);
  const student = await loadStudent(tenantId, { id: req.params.studentId });
  if (!student) fail(res, 404, "Student not found");
  await assertHodOwnsBranch(req, student.branchId);
  const options = { includeDrafts: true };
  if (req.user.role === "faculty" && !req.examinationCell) {
    const faculty = await facultyFor(tenantId, req.user);
    const teaches = faculty && (await prisma.facultyAssignment.findFirst({
      where: { tenantId, facultyId: faculty.id, branchId: student.branchId, section: student.section, year: student.year, semester },
      select: { id: true }
    }));
    if (!teaches) fail(res, 403, "You can only view memos of students in classes you teach");
    const access = await buildAccess(req);
    options.filterSubject = (subjectId) => access.can(studentView(student), subjectId, semester);
  }
  res.json({ success: true, message: "Memo", data: await buildMemo(tenantId, student.id, semester, examType, options) });
});

module.exports = { publishResults, listClasses, getSheet, getTemplate, uploadResults, saveEntries, myAvailable, myMemo, studentMemo, buildMemo, available };
