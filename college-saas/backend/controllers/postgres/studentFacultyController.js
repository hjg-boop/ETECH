'use strict';
const asyncHandler = require('express-async-handler');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const prisma = require('../../services/db/prisma');
const { parentFields } = require("../../utils/parentFields");
const { parseResidence, parseYesNo, syncFeeServices } = require("../../utils/studentServices");
const { limitsFor } = require("../../config/plans");
const XLSX = require("xlsx");
const { serializable } = require("../../services/postgres/operations");
const { admissionYearFromRoll } = require("../../utils/studentCohort");

async function syncServices(req, student, isNew) {

  const tenantId = String(req.tenant._id);
  const { currentAcademicYear } = require("../../services/postgres/academicYear");
  const { ensureFeeAccount, setStudentService } = require("./feeController");
  const { warnings } = await syncFeeServices({ ...student, _id: student.id }, req.user.id, {
    fees: {
      ensureFeeAccount: async (id) => ensureFeeAccount(tenantId, id, await currentAcademicYear(tenantId), req.user.id),
      setService: (account, category, enabled) => setStudentService(tenantId, account.id, category, enabled, req.user.id)
    }
  }, { isNew });
  return warnings;
}

const id = () => crypto.randomBytes(12).toString('hex');
const tenantOf = (req) => {
  const tenantId = String(req.tenant?._id || '');
  if (!tenantId) throw Object.assign(new Error('College context is missing'), { status: 404 });
  return tenantId;
};
const fail = (status, message) => Object.assign(new Error(message), { statusCode: status });
const safeUserSelect = { id: true, name: true, email: true, phone: true, status: true, photo: true };
const studentInclude = { user: { select: safeUserSelect }, branch: true };
const facultyInclude = { user: { select: safeUserSelect }, department: true };
const withLegacyId = (record) => record ? { ...record, _id: record.id } : record;
const studentShape = (record) => record ? { ...withLegacyId(record), user: withLegacyId(record.user), branch: withLegacyId(record.branch) } : record;
const facultyShape = (record) => record ? { ...withLegacyId(record), user: withLegacyId(record.user), department: withLegacyId(record.department) } : record;
const normalizeEmail = (v) => String(v || '').trim().toLowerCase();
const validYearSemester = (year, semester) => Number.isInteger(Number(year)) && Number(year) >= 1 && Number(year) <= 5 && Number.isInteger(Number(semester)) && Number(semester) >= 1 && Number(semester) <= 10;
const expectedRollPrefix = (admissionYear, branchCode) => `${String(Number(admissionYear) % 100).padStart(2, '0')}${String(branchCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '')}`;
function validateRollNumber(rollNumber, admissionYear, branchCode) {
  const inferred = admissionYearFromRoll(rollNumber);
  const year = admissionYear == null || admissionYear === '' ? inferred : Number(admissionYear);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw fail(400, 'Set the student admission year or use a roll number that begins with the two-digit admission year');
  const prefix = expectedRollPrefix(year, branchCode);
  if (!new RegExp(`^${prefix}\\d{3,}$`).test(String(rollNumber || '').toUpperCase())) throw fail(400, `Roll number must use ${prefix} followed by at least three digits (for example ${prefix}002)`);
  return year;
}
const classKey = (row) => `${row.branchId}:${Number(row.year)}:${Number(row.semester)}:${String(row.section || '').toUpperCase()}`;
async function facultyStudentScopes(tenantId, facultyId) {
  const [assignments, slots, subjects] = await Promise.all([
    prisma.facultyAssignment.findMany({ where: { tenantId, facultyId }, select: { branchId: true, year: true, semester: true, section: true, subjectId: true } }),
    prisma.timetableSlot.findMany({ where: { tenantId, facultyId }, select: { branchId: true, year: true, semester: true, section: true, subjectId: true } }),
    prisma.subject.findMany({ where: { tenantId, facultyId }, select: { id: true, branchId: true, year: true, semester: true } }),
  ]);
  const exact = new Map();
  for (const row of [...assignments, ...slots]) exact.set(classKey(row), { branchId: row.branchId, year: Number(row.year), semester: Number(row.semester), section: String(row.section || 'A').toUpperCase() });
  const exactSubjects = new Set([...assignments, ...slots].map((row) => row.subjectId));
  const broad = new Map(subjects.filter((row) => !exactSubjects.has(row.id)).map((row) => [`${row.branchId}:${row.year}:${row.semester}`, { branchId: row.branchId, year: Number(row.year), semester: Number(row.semester) }]));
  return [...exact.values(), ...broad.values()];
}

const getStudents = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);const { search, branch, year, semester, section, status, academicStatus } = req.query;
  const where = { tenantId };
  const and = [];
  if (req.user.role === 'hod') {
    if (!req.user.departmentId) throw fail(403, 'Your account has no department assigned');
    where.branch = { is: { departmentId: req.user.departmentId, ...(branch ? { id: branch } : {}) } };
  } else if (branch) where.branchId = String(branch);
  if (req.user.role === 'faculty') {
    const faculty = await prisma.faculty.findFirst({ where: { tenantId, userId: req.user.id }, select: { id: true } });
    if (!faculty) throw fail(403, 'Faculty profile not found');
    const scopes = await facultyStudentScopes(tenantId, faculty.id);
    const scopeWhere = scopes.map((scope) => ({ branchId: scope.branchId, year: scope.year, semester: scope.semester, ...(scope.section ? { section: scope.section } : {}) }));
    if (scopeWhere.length) and.push({ OR: scopeWhere });
    else where.id = '__no_assigned_class__';
  }
  if (year) where.year = Number(year);
  if (semester) where.semester = Number(semester);
  if (section) where.section = String(section);
  if (status) where.user = { is: { status: String(status) } };
  if (academicStatus) {
    if (!["active", "detained", "discontinued", "alumni"].includes(academicStatus)) throw fail(400, "Choose a valid academic status");
    where.studentStatus = academicStatus;
  }
  if (search) and.push({ OR: [
  { rollNumber: { contains: String(search), mode: 'insensitive' } },
  { user: { is: { name: { contains: String(search), mode: 'insensitive' } } } },
  { user: { is: { email: { contains: String(search), mode: 'insensitive' } } } }] });
  if (and.length) where.AND = and;

  const rows = await prisma.student.findMany({ where, include: studentInclude, orderBy: [{ year: 'asc' }, { section: 'asc' }, { rollNumber: 'asc' }] });
  res.json({ success: true, message: 'Students fetched', data: rows.map(studentShape) });
});

const getNextRollNumber = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const branchId = String(req.query.branch || ''); const admissionYear = Number(req.query.admissionYear);
  if (!Number.isInteger(admissionYear) || admissionYear < 2000 || admissionYear > 2100) throw fail(400, 'Choose a valid admission year');
  const branch = await prisma.branch.findFirst({ where: { tenantId, id: branchId }, select: { id: true, code: true } });
  if (!branch) throw fail(400, 'Choose a valid branch');
  const prefix = expectedRollPrefix(admissionYear, branch.code);
  const matches = await prisma.student.findMany({ where: { tenantId, branchId, rollNumber: { startsWith: prefix } }, select: { rollNumber: true } });
  const pattern = new RegExp(`^${prefix}(\\d+)$`);
  const highest = matches.reduce((value, row) => {
    const match = row.rollNumber.match(pattern);
    return match ? Math.max(value, Number(match[1])) : value;
  }, 0);
  res.json({ success: true, message: 'Next roll number generated', data: { rollNumber: `${prefix}${String(highest + 1).padStart(3, '0')}`, admissionYear, branchCode: branch.code } });
});

const getStudentById = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const row = await prisma.student.findFirst({ where: { tenantId, id: String(req.params.id) }, include: studentInclude });
  if (!row) throw fail(404, 'Student not found');
  if (req.user.role === 'student' && row.userId !== req.user.id) throw fail(403, "Not authorized to view another student's record");
  if (req.user.role === 'hod' && row.branch.departmentId !== req.user.departmentId) throw fail(403, 'Not authorized to view this student');
  if (req.user.role === 'faculty') {
    const faculty = await prisma.faculty.findFirst({ where: { tenantId, userId: req.user.id }, select: { id: true } });
    const scopes = faculty ? await facultyStudentScopes(tenantId, faculty.id) : [];
    const allowed = scopes.some((scope) => scope.branchId === row.branchId && scope.year === row.year && scope.semester === row.semester && (!scope.section || scope.section === row.section));
    if (!allowed) throw fail(403, 'You can only view students in classes you teach');
  }
  res.json({ success: true, message: 'Student fetched', data: studentShape(row) });
});

const getMyStudentProfile = asyncHandler(async (req, res) => {
  const row = await prisma.student.findFirst({ where: { tenantId: tenantOf(req), userId: req.user.id }, include: studentInclude });
  if (!row) throw fail(404, 'Student profile not found');
  res.json({ success: true, message: 'Profile fetched', data: studentShape(row) });
});

const persistStudent = async (req, b) => {
  const tenantId = tenantOf(req);
  const name = String(b.name || '').trim();const email = normalizeEmail(b.email);const rollNumber = String(b.rollNumber || '').trim().toUpperCase();
  if (!name || !email || !b.password || String(b.password).length < 6 || !rollNumber || !b.branch || !validYearSemester(b.year, b.semester)) throw fail(400, 'Missing or invalid required student fields');
  const parent = parentFields(b);
  if (parent.error) throw fail(400, parent.error);
  if (b.residence && !['day_scholar', 'hosteller'].includes(b.residence)) throw fail(400, 'Invalid residence');
  if (b.usesCollegeBus !== undefined && typeof b.usesCollegeBus !== 'boolean') throw fail(400, 'usesCollegeBus must be true or false');
  const branch = await prisma.branch.findFirst({ where: { tenantId, id: String(b.branch) } });
  if (!branch) throw fail(400, 'Invalid branch');
  const admissionYear = validateRollNumber(rollNumber, b.admissionYear, branch.code);
  const hashed = await bcrypt.hash(String(b.password), 12);const userId = id();const studentId = id();
  try {
    const row = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { id: userId, tenantId, name, email, password: hashed, role: 'student', phone: b.phone ? String(b.phone) : null, status: b.status === 'inactive' ? 'inactive' : 'active' } });
      return tx.student.create({ data: {
          id: studentId, tenantId, userId: user.id, rollNumber, branchId: branch.id,
          year: Number(b.year), semester: Number(b.semester), section: String(b.section || 'A').trim(),
          admissionYear,
          residence: b.residence || 'day_scholar', usesCollegeBus: b.usesCollegeBus ?? false,
          ...parent.value
        }, include: studentInclude });
    });
    return row;
  } catch (e) {
    if (e.code === 'P2002') throw fail(409, 'Email or roll number already exists in this college');
    if (e.code === 'P2003') throw fail(400, 'Invalid branch or related record');
    throw e;
  }
};

const createStudent = asyncHandler(async (req, res) => {
  const row = await persistStudent(req, req.body || {});
  res.status(201).json({ success: true, message: "Student created", data: studentShape(row), warnings: await syncServices(req, row, true) });
});

const updateStudent = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);const b = req.body || {};
  const existing = await prisma.student.findFirst({ where: { tenantId, id: String(req.params.id) }, include: studentInclude });
  if (!existing) throw fail(404, 'Student not found');
  const isSelf = req.user.role === 'student' && existing.userId === req.user.id;
  const isAdmin = req.user.role === 'admin';
  if (!isSelf && !isAdmin) throw fail(403, 'Not authorized to update this student');
  if (isSelf) {
    if (b.phone !== undefined) await prisma.user.update({ where: { tenantId_id: { tenantId, id: existing.userId } }, data: { phone: String(b.phone) } });
  } else {
    const studentData = {};const userData = {};
    let departmentChanged = false;
    for (const k of ['rollNumber', 'section', 'fatherName', 'motherName', 'parentPhone']) if (b[k] !== undefined) studentData[k] = b[k] === '' ? null : String(b[k]).trim();
    const parent = parentFields({ ...existing, ...b });
    if (parent.error) throw fail(400, parent.error);
    for (const field of ["fatherName", "motherName", "parentPhone"]) {
      if (b[field] !== undefined) studentData[field] = parent.value[field];
    }
    if (b.rollNumber !== undefined) studentData.rollNumber = String(b.rollNumber).trim().toUpperCase();
    for (const k of ['year', 'semester']) if (b[k] !== undefined) studentData[k] = Number(b[k]);
    if ((studentData.year !== undefined || studentData.semester !== undefined) && !validYearSemester(studentData.year ?? existing.year, studentData.semester ?? existing.semester)) throw fail(400, 'Invalid year or semester');
    if (b.branch !== undefined) {
      const branch = await prisma.branch.findFirst({ where: { tenantId, id: String(b.branch) } });
      if (!branch) throw fail(400, 'Invalid branch');studentData.branchId = branch.id;
      departmentChanged = branch.departmentId !== existing.branch.departmentId;
    }
    if (b.rollNumber !== undefined || b.branch !== undefined || b.admissionYear !== undefined) {
      const targetBranchId = studentData.branchId || existing.branchId;
      const targetBranch = b.branch !== undefined ? await prisma.branch.findFirst({ where: { tenantId, id: targetBranchId }, select: { id: true, code: true } }) : existing.branch;
      const targetRoll = studentData.rollNumber || existing.rollNumber;
      const targetAdmissionYear = b.admissionYear === undefined ? existing.admissionYear : b.admissionYear;
      const changed = targetRoll !== existing.rollNumber || targetBranchId !== existing.branchId || (targetAdmissionYear !== '' && Number(targetAdmissionYear) !== Number(existing.admissionYear));
      if (changed) studentData.admissionYear = validateRollNumber(targetRoll, targetAdmissionYear, targetBranch.code);
    }
    if (b.residence !== undefined) {if (!['day_scholar', 'hosteller'].includes(b.residence)) throw fail(400, 'Invalid residence');studentData.residence = b.residence;}
    if (b.usesCollegeBus !== undefined) {if (typeof b.usesCollegeBus !== 'boolean') throw fail(400, 'usesCollegeBus must be true or false');studentData.usesCollegeBus = b.usesCollegeBus;}
    for (const k of ['name', 'email', 'phone', 'status']) if (b[k] !== undefined) userData[k] = k === 'email' ? normalizeEmail(b[k]) : b[k];
    try {
      await prisma.$transaction(async (tx) => {
        if (Object.keys(studentData).length) await tx.student.update({ where: { tenantId_id: { tenantId, id: existing.id } }, data: studentData });
        if (Object.keys(userData).length) await tx.user.update({ where: { tenantId_id: { tenantId, id: existing.userId } }, data: userData });
        if (departmentChanged) await tx.academicDuty.updateMany({
          where: { tenantId, studentId: existing.id, endedAt: null }, data: { endedAt: new Date() },
        });
      });
    } catch (e) {if (e.code === 'P2002') throw fail(409, 'Email or roll number already exists in this college');throw e;}
  }
  const updated = await prisma.student.findFirst({ where: { tenantId, id: existing.id }, include: studentInclude });
  const warnings = isAdmin && (b.residence !== undefined || b.usesCollegeBus !== undefined) ?
  await syncServices(req, updated, false) : [];
  res.json({ success: true, message: "Student updated", data: studentShape(updated), warnings });
});

const resetStudentPassword = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);const row = await prisma.student.findFirst({ where: { tenantId, id: String(req.params.id) } });
  if (!row) throw fail(404, 'Student not found');
  const password = String(req.body?.newPassword || '');if (password.length < 6) throw fail(400, 'New password must be at least 6 characters');
  const hash = await bcrypt.hash(password, 12);
  await prisma.user.update({ where: { tenantId_id: { tenantId, id: row.userId } }, data: { password: hash } });
  res.json({ success: true, message: 'Password reset', data: {} });
});

const deleteStudent = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);const row = await prisma.student.findFirst({ where: { tenantId, id: String(req.params.id) } });
  if (!row) throw fail(404, 'Student not found');
  await prisma.user.delete({ where: { tenantId_id: { tenantId, id: row.userId } } });
  res.json({ success: true, message: 'Student deleted', data: {} });
});

const getFaculty = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);const { search, department } = req.query;const where = { tenantId };
  if (req.user.role === 'hod') {
    if (!req.user.departmentId) throw fail(403, 'Your account has no department assigned');
    where.departmentId = req.user.departmentId;
  } else if (department) where.departmentId = String(department);
  if (search) where.OR = [{ employeeId: { contains: String(search), mode: 'insensitive' } }, { user: { is: { name: { contains: String(search), mode: 'insensitive' } } } }, { user: { is: { email: { contains: String(search), mode: 'insensitive' } } } }];
  const rows = await prisma.faculty.findMany({ where, include: facultyInclude, orderBy: { createdAt: 'desc' } });
  res.json({ success: true, message: 'Faculty fetched', data: rows.map(facultyShape) });
});

const getFacultyById = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);const row = await prisma.faculty.findFirst({ where: { tenantId, id: String(req.params.id) }, include: facultyInclude });
  if (!row) throw fail(404, 'Faculty not found');
  if (req.user.role === 'hod' && row.departmentId !== req.user.departmentId) throw fail(403, 'Not authorized to view this faculty');
  res.json({ success: true, message: 'Faculty fetched', data: facultyShape(row) });
});

const getMyFacultyProfile = asyncHandler(async (req, res) => {
  const row = await prisma.faculty.findFirst({ where: { tenantId: tenantOf(req), userId: req.user.id }, include: facultyInclude });
  if (!row) throw fail(404, 'Faculty profile not found');
  const recentNotices =
  await require("../../services/postgres/noticeQueries").recentAuthorNotices(prisma, tenantOf(req), req.user.id);

  const uploadedDocsCount =
  await prisma.document.count({ where: { tenantId: tenantOf(req), uploadedById: req.user.id } });
  const subjects = await prisma.subject.findMany({
    where: { tenantId: tenantOf(req), facultyId: row.id }, include: { branch: true }
  });
  const assignedSubjects = subjects.map((subject) => ({ ...subject, _id: subject.id, branch: { ...subject.branch, _id: subject.branch.id } }));
  res.json({ success: true, message: 'Profile fetched', data: { faculty: facultyShape(row), assignedSubjects, uploadedDocsCount, recentNotices } });
});

const createFaculty = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);const b = req.body || {};const name = String(b.name || '').trim();const email = normalizeEmail(b.email);const employeeId = String(b.employeeId || '').trim();
  if (!name || !email || !b.password || String(b.password).length < 6 || !employeeId || !b.department) throw fail(400, 'Missing required faculty fields');
  const department = await prisma.department.findFirst({ where: { tenantId, id: String(b.department) } });
  if (!department) throw fail(400, 'Invalid department');
  const userId = id();const facultyId = id();const password = await bcrypt.hash(String(b.password), 12);
  try {
    const row = await serializable(async (tx) => {
      const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { plan: true, limitOverrides: true } });
      const limit = limitsFor(tenant).faculty;
      if (limit != null && await tx.faculty.count({ where: { tenantId } }) >= limit) {
        throw fail(402, "The college has reached its faculty limit");
      }
      const user = await tx.user.create({ data: { id: userId, tenantId, name, email, password, role: 'faculty', phone: b.phone ? String(b.phone) : null, status: b.status === 'inactive' ? 'inactive' : 'active' } });
      return tx.faculty.create({ data: { id: facultyId, tenantId, userId: user.id, employeeId, departmentId: department.id, designation: b.designation || 'Assistant Professor', qualification: b.qualification ? String(b.qualification) : null, experienceYears: b.experienceYears == null || b.experienceYears === '' ? null : Number(b.experienceYears), bio: b.bio ? String(b.bio) : null }, include: facultyInclude });
    });
    res.status(201).json({ success: true, message: 'Faculty created', data: facultyShape(row) });
  } catch (e) {if (e.code === 'P2002') throw fail(409, 'Email or employee ID already exists in this college');if (e.code === 'P2003') throw fail(400, 'Invalid department');throw e;}
});

const updateFaculty = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);const b = req.body || {};const row = await prisma.faculty.findFirst({ where: { tenantId, id: String(req.params.id) } });
  if (!row) throw fail(404, 'Faculty not found');
  const isSelf = req.user.role === 'faculty' && row.userId === req.user.id;const isAdmin = req.user.role === 'admin';
  if (!isSelf && !isAdmin) throw fail(403, 'Not authorized to update this faculty');
  if (isSelf) {if (b.phone !== undefined) await prisma.user.update({ where: { tenantId_id: { tenantId, id: row.userId } }, data: { phone: String(b.phone) } });} else
  {
    const facultyData = {};const userData = {};
    for (const k of ['employeeId', 'designation', 'qualification', 'bio']) if (b[k] !== undefined) facultyData[k] = b[k] === '' ? null : String(b[k]);
    if (b.experienceYears !== undefined) facultyData.experienceYears = b.experienceYears === '' || b.experienceYears === null ? null : Number(b.experienceYears);
    if (facultyData.experienceYears !== undefined && (!Number.isInteger(facultyData.experienceYears) || facultyData.experienceYears < 0)) throw fail(400, 'experienceYears must be a non-negative integer');
    if (b.department !== undefined) {const d = await prisma.department.findFirst({ where: { tenantId, id: String(b.department) } });if (!d) throw fail(400, 'Invalid department');facultyData.departmentId = d.id;}
    for (const k of ['name', 'email', 'phone', 'status']) if (b[k] !== undefined) userData[k] = k === 'email' ? normalizeEmail(b[k]) : b[k];
    try {
      await prisma.$transaction(async (tx) => {
        if (Object.keys(facultyData).length) await tx.faculty.update({ where: { tenantId_id: { tenantId, id: row.id } }, data: facultyData });
        if (Object.keys(userData).length) await tx.user.update({ where: { tenantId_id: { tenantId, id: row.userId } }, data: userData });
        if (facultyData.departmentId && facultyData.departmentId !== row.departmentId) await tx.academicDuty.updateMany({
          where: { tenantId, facultyId: row.id, departmentId: { not: facultyData.departmentId }, endedAt: null },
          data: { endedAt: new Date() },
        });
      });
    }
    catch (e) {if (e.code === 'P2002') throw fail(409, 'Email or employee ID already exists in this college');throw e;}
  }
  const updated = await prisma.faculty.findFirst({ where: { tenantId, id: row.id }, include: facultyInclude });
  res.json({ success: true, message: 'Faculty updated', data: facultyShape(updated) });
});

const deleteFaculty = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);const row = await prisma.faculty.findFirst({ where: { tenantId, id: String(req.params.id) } });
  if (!row) throw fail(404, 'Faculty not found');
  try {
    await prisma.user.delete({ where: { tenantId_id: { tenantId, id: row.userId } } });
  } catch (error) {
    if (error.code === "P2003") throw fail(409, "Faculty has linked records. Set the account to inactive to preserve its history.");
    throw error;
  }
  res.json({ success: true, message: 'Faculty deleted', data: {} });
});

const bulkImportStudents = asyncHandler(async (req, res) => {
  if (!req.file) throw fail(400, "Please upload a .xlsx, .xls, or .csv file");
  let rows;
  let rawRows;
  try {
    const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    rows = XLSX.utils.sheet_to_json(sheet, { defval: "", raw: false });
    rawRows = XLSX.utils.sheet_to_json(sheet, { defval: "", raw: true });
  } catch {
    throw fail(400, "The uploaded spreadsheet could not be read");
  }
  if (!rows.length) throw fail(400, "The uploaded file has no data rows");
  const tenantId = tenantOf(req);
  const branches = await prisma.branch.findMany({ where: { tenantId }, select: { id: true, code: true } });
  const branchByCode = new Map(branches.map((row) => [row.code.toUpperCase(), row.id]));
  const limit = limitsFor(req.tenant).students;
  let used = limit == null ? 0 : await prisma.student.count({ where: { tenantId, studentStatus: "active" } });
  const results = { total: rows.length, successCount: 0, errorCount: 0, errors: [], warnings: [] };
  for (const [index, row] of rows.entries()) {
    const raw = rawRows[index] || {};
    const rollNumber = String(row.RollNumber || "").trim().toUpperCase();
    try {
      if (typeof raw.Password === "number" || typeof raw.RollNumber === "number") {
        throw fail(400, "Store Password and RollNumber as text to preserve leading zeros");
      }
      const residence = parseResidence(row.Residence || row.ResidenceType);
      if (!residence) throw fail(400, 'Residence must be "Hosteller" or "Day Scholar"');
      const usesCollegeBus = parseYesNo(row.UsesBus === "" || row.UsesBus === undefined ? row.UsesCollegeBus : row.UsesBus);
      if (usesCollegeBus === null) throw fail(400, 'UsesBus must be "Yes" or "No"');
      const branchCode = String(row.BranchCode || "").trim().toUpperCase();
      const branch = branchByCode.get(branchCode);
      if (!branch) throw fail(400, `No branch with code "${branchCode}" exists`);
      if (limit != null && used >= limit) throw fail(402, "Student plan limit reached");
      const student = await persistStudent(req, {
        name: row.Name, email: row.Email, phone: row.Phone, password: String(row.Password || "").trim(), rollNumber, branch,
        year: row.Year, semester: row.Semester, section: row.Section, fatherName: row.FatherName, motherName: row.MotherName,
        parentPhone: typeof raw.ParentPhone === "number" ? String(Math.round(raw.ParentPhone)) : row.ParentPhone,
        residence, usesCollegeBus
      });
      results.successCount += 1;
      used += 1;
      for (const message of await syncServices(req, student, true)) results.warnings.push({ row: index + 2, rollNumber, message });
    } catch (error) {
      if (!error.statusCode) throw error;
      results.errorCount += 1;
      results.errors.push({ row: index + 2, rollNumber: rollNumber || "(missing)", message: error.message });
    }
  }
  res.json({ success: true, message: `Imported ${results.successCount} students`, data: results });
});

const assignSubject = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const faculty = await prisma.faculty.findUnique({ where: { tenantId, id: req.params.id }, select: { id: true, departmentId: true } });
  if (!faculty) throw fail(404, "Faculty not found");
  const subject = await prisma.subject.findUnique({ where: { tenantId, id: String(req.body.subjectId || "") } });
  if (!subject) throw fail(404, "Subject not found");
  if (subject.departmentId !== faculty.departmentId) throw fail(400, "Choose a faculty member in the subject's department");
  const updated = await prisma.subject.update({ where: { tenantId, id: subject.id }, data: { facultyId: faculty.id } });
  res.json({ success: true, message: "Subject assigned", data: withLegacyId(updated) });
});

module.exports = { getStudents, getNextRollNumber, getStudentById, getMyStudentProfile, createStudent, updateStudent, resetStudentPassword, deleteStudent, getFaculty, getFacultyById, getMyFacultyProfile, createFaculty, updateFaculty, deleteFaculty, bulkImportStudents, assignSubject };
