const {programWhere}=require("../../../utils/programFilter");
'use strict';
const asyncHandler = require('express-async-handler');
const crypto = require('crypto');
const prisma = require('../../../services/db/prisma');

const newId = () => crypto.randomBytes(12).toString('hex');
const tenantOf = (req) => {
  const tenantId = String(req.tenant?._id || '');
  if (!tenantId) throw Object.assign(new Error('College context is missing'), { statusCode: 404 });
  return tenantId;
};
const fail = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const upper = (v) => String(v || '').trim().toUpperCase();
const validYearSemester = (year, semester) => Number.isInteger(Number(year)) && Number(year) >= 1 && Number(year) <= 5 && Number.isInteger(Number(semester)) && Number(semester) >= 1 && Number(semester) <= 15;
const legacy = (row) => row ? { ...row, _id: row.id } : row;
const departmentShape = (row) => legacy(row);
const branchShape = (row) => row ? { ...legacy(row), department: legacy(row.department) } : row;
const sectionShape = (row) => row ? { ...legacy(row), branch: branchShape(row.branch) } : row;
const subjectShape = (row) => row ? { ...legacy(row), department: legacy(row.department), branch: legacy(row.branch), faculty: row.faculty ? { ...legacy(row.faculty), user: legacy(row.faculty.user) } : null } : row;
const assignmentShape = (row) => row ? { ...legacy(row), faculty: row.faculty ? { ...legacy(row.faculty), user: legacy(row.faculty.user) } : null, department: legacy(row.department), branch: legacy(row.branch), subject: subjectShape(row.subject) } : row;
const subjectInclude = { department: true, branch: true, faculty: { include: { user: { select: { id: true, name: true, email: true } } } } };
const assignmentInclude = { faculty: { include: { user: { select: { id: true, name: true, email: true } } } }, department: true, branch: true, subject: { include: subjectInclude } };

async function ensureHodDepartment(req, departmentId) {
  if (req.user.role !== 'hod') return;
  if (!req.user.departmentId || String(req.user.departmentId) !== String(departmentId)) throw fail(403, 'You can only access your own department');
}
async function getBranchOrFail(tenantId, branchId) {
  const branch = await prisma.branch.findFirst({ where: { tenantId, id: String(branchId) }, include: { department: true } });
  if (!branch) throw fail(400, 'Invalid branch');
  return branch;
}

// Departments
const getDepartments = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const where = { tenantId };
  if (req.user?.role === 'hod') where.id = String(req.user.departmentId || '');
  const rows = await prisma.department.findMany({ where, orderBy: { name: 'asc' } });
  res.json({ success: true, message: 'Departments fetched', data: rows.map(departmentShape) });
});
const getPublicDepartments = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const rows = await prisma.department.findMany({ where: { tenantId }, orderBy: { name: 'asc' } });
  res.json({ success: true, message: 'Departments fetched', data: rows.map(departmentShape) });
});
const createDepartment = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const name = String(req.body.name || '').trim(); const code = upper(req.body.code);
  if (!name || !code) throw fail(400, 'Name and code are required');
  try {
    const row = await prisma.department.create({ data: { id: newId(), tenantId, name, code, description: req.body.description ? String(req.body.description).trim() : null } });
    res.status(201).json({ success: true, message: 'Department created', data: departmentShape(row) });
  } catch (e) { if (e.code === 'P2002') throw fail(409, 'Department code already exists in this college'); throw e; }
});
const updateDepartment = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const row = await prisma.department.findFirst({ where: { tenantId, id: String(req.params.id) } });
  if (!row) throw fail(404, 'Department not found');
  const data = {};
  if (req.body.name !== undefined) data.name = String(req.body.name).trim();
  if (req.body.code !== undefined) data.code = upper(req.body.code);
  if (req.body.description !== undefined) data.description = req.body.description ? String(req.body.description).trim() : null;
  try { const updated = await prisma.department.update({ where: { tenantId_id: { tenantId, id: row.id } }, data }); res.json({ success: true, message: 'Department updated', data: departmentShape(updated) }); }
  catch (e) { if (e.code === 'P2002') throw fail(409, 'Department code already exists in this college'); throw e; }
});
const deleteDepartment = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const row = await prisma.department.findFirst({ where: { tenantId, id: String(req.params.id) } });
  if (!row) throw fail(404, 'Department not found');
  try { await prisma.department.delete({ where: { tenantId_id: { tenantId, id: row.id } } }); }
  catch (e) { if (e.code === 'P2003' || e.code === 'P2014') throw fail(409, 'Department is in use. Remove its branches, faculty and subjects first.'); throw e; }
  res.json({ success: true, message: 'Department deleted', data: {} });
});

// Branches
const getBranches = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const where = { tenantId };
  if (req.user?.role === 'hod' && !req.examinationCell) where.departmentId = String(req.user.departmentId || '');
  else if (req.query.department) where.departmentId = String(req.query.department);
  const rows = await prisma.branch.findMany({ where:programWhere(where,req,""), include: { department: true }, orderBy: { name: 'asc' } });
  res.json({ success: true, message: 'Branches fetched', data: rows.map(branchShape) });
});
const getPublicBranches = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const rows = await prisma.branch.findMany({ where: { tenantId }, include: { department: true }, orderBy: { name: 'asc' } });
  res.json({ success: true, message: 'Branches fetched', data: rows.map(branchShape) });
});
const createBranch = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const { name, code, department } = req.body;
  if (!String(name || '').trim() || !upper(code) || !department) throw fail(400, 'Name, code and department are required');
  await ensureHodDepartment(req, department);
  const dept = await prisma.department.findFirst({ where: { tenantId, id: String(department) } });
  if (!dept) throw fail(400, 'Invalid department');
  const totalYears = req.body.totalYears == null ? 4 : Number(req.body.totalYears);
  if (!Number.isInteger(totalYears) || totalYears < 1 || totalYears > 5) throw fail(400, 'totalYears must be between 1 and 5');
  const programType = ['Diploma', 'BTech', 'MTech', 'MBA', 'Degree', 'Other'].includes(req.body.programType) ? req.body.programType : 'BTech';
  const termsPerYear = req.body.termsPerYear == null ? 2 : Number(req.body.termsPerYear);
  if (![1, 2, 3].includes(termsPerYear)) throw fail(400, 'termsPerYear must be 1, 2 or 3');
  try {
    const row = await prisma.branch.create({ data: { id: newId(), tenantId, name: String(name).trim(), code: upper(code), departmentId: dept.id, totalYears, programType, termsPerYear }, include: { department: true } });
    res.status(201).json({ success: true, message: 'Branch created', data: branchShape(row) });
  } catch (e) { if (e.code === 'P2002') throw fail(409, 'Branch code already exists in this department'); throw e; }
});
const updateBranch = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const row = await prisma.branch.findFirst({ where: { tenantId, id: String(req.params.id) } });
  if (!row) throw fail(404, 'Branch not found');
  await ensureHodDepartment(req, row.departmentId);
  const data = {};
  if (req.body.name !== undefined) data.name = String(req.body.name).trim();
  if (req.body.code !== undefined) data.code = upper(req.body.code);
  if (req.body.totalYears !== undefined) { const n = Number(req.body.totalYears); if (!Number.isInteger(n) || n < 1 || n > 5) throw fail(400, 'totalYears must be between 1 and 5'); data.totalYears = n; }
  if (req.body.programType !== undefined) { if (!['Diploma', 'BTech', 'MTech', 'MBA', 'Degree', 'Other'].includes(req.body.programType)) throw fail(400, 'Choose a supported program type'); data.programType = req.body.programType; }
  if (req.body.termsPerYear !== undefined) { const n = Number(req.body.termsPerYear); if (![1, 2, 3].includes(n)) throw fail(400, 'termsPerYear must be 1, 2 or 3'); data.termsPerYear = n; }
  if (req.body.department !== undefined) { await ensureHodDepartment(req, req.body.department); const d = await prisma.department.findFirst({ where: { tenantId, id: String(req.body.department) } }); if (!d) throw fail(400, 'Invalid department'); data.departmentId = d.id; }
  if(req.body.gradingPolicy !== undefined) {
    const policy=req.body.gradingPolicy;
    if(!policy || !['percentage','cgpa'].includes(policy.mode) || !Number.isFinite(policy.passPercent) ||
       policy.passPercent<0 || policy.passPercent>100 || !Number.isInteger(policy.maxBacklogs) ||
       policy.maxBacklogs<0 || policy.maxBacklogs>50 || !Array.isArray(policy.bands) || policy.bands.length<2 || policy.bands.length>12 ||
       policy.bands.some((b,i)=>!Number.isFinite(b.min)||b.min<0||b.min>100||typeof b.grade!=='string'||!/^[A-Za-z0-9+-]{1,8}$/.test(b.grade)||!Number.isFinite(b.points)||b.points<0||b.points>10||(i>0&&b.min>=policy.bands[i-1].min)) ||
       policy.bands.at(-1).min!==0) throw fail(400,'Invalid grading policy');
    data.gradingPolicy=policy;
  }
  try { const updated = await prisma.branch.update({ where: { tenantId_id: { tenantId, id: row.id } }, data, include: { department: true } }); res.json({ success: true, message: 'Branch updated', data: branchShape(updated) }); }
  catch (e) { if (e.code === 'P2002') throw fail(409, 'Branch code already exists in this department'); throw e; }
});
const deleteBranch = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const row = await prisma.branch.findFirst({ where: { tenantId, id: String(req.params.id) } });
  if (!row) throw fail(404, 'Branch not found'); await ensureHodDepartment(req, row.departmentId);
  try { await prisma.branch.delete({ where: { tenantId_id: { tenantId, id: row.id } } }); }
  catch (e) { if (e.code === 'P2003' || e.code === 'P2014') throw fail(409, 'Branch is in use by students, sections or subjects'); throw e; }
  res.json({ success: true, message: 'Branch deleted', data: {} });
});

// Sections
const getSections = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const where = { tenantId };
  if (req.user.role === 'hod') where.branch = { is: { departmentId: String(req.user.departmentId || '') } };
  else if (req.query.branch) where.branchId = String(req.query.branch);
  if (req.query.year) where.year = Number(req.query.year);
  if (req.query.semester) where.semester = Number(req.query.semester);
  const rows = await prisma.section.findMany({ where:programWhere(where,req,"branch"), include: { branch: { include: { department: true } } }, orderBy: [{ year: 'asc' }, { semester: 'asc' }, { name: 'asc' }] });
  res.json({ success: true, message: 'Sections fetched', data: rows.map(sectionShape) });
});
const createSection = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const { branch, year, semester } = req.body; const name = upper(req.body.name);
  if (!branch || !validYearSemester(year, semester) || !name) throw fail(400, 'branch, valid year, semester and name are required');
  const b = await getBranchOrFail(tenantId, branch); await ensureHodDepartment(req, b.departmentId);
  if (Number(year) > b.totalYears) throw fail(400, 'Year exceeds the branch duration');
  if (!require('../../../utils/programTerms').validTerm(Number(year),Number(semester),b.termsPerYear)) throw fail(400, `This program has ${b.termsPerYear} term(s) per year`);
  try { const row = await prisma.section.create({ data: { id: newId(), tenantId, branchId: b.id, year: Number(year), semester: Number(semester), name }, include: { branch: { include: { department: true } } } }); res.status(201).json({ success: true, message: 'Section created', data: sectionShape(row) }); }
  catch (e) { if (e.code === 'P2002') throw fail(409, 'This section already exists for the selected branch, year and semester'); throw e; }
});
const deleteSection = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const row = await prisma.section.findFirst({ where: { tenantId, id: String(req.params.id) }, include: { branch: true } });
  if (!row) throw fail(404, 'Section not found'); await ensureHodDepartment(req, row.branch.departmentId);
  await prisma.section.delete({ where: { id: row.id } }); res.json({ success: true, message: 'Section deleted', data: {} });
});

// Subjects
const getSubjects = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const where = { tenantId };
  if (req.user.role === 'hod' && !req.examinationCell) where.departmentId = String(req.user.departmentId || '');
  else if (req.query.department) where.departmentId = String(req.query.department);
  if (req.query.branch) where.branchId = String(req.query.branch);
  if (req.query.year) where.year = Number(req.query.year);
  if (req.query.semester) where.semester = Number(req.query.semester);
  if (req.query.search) where.OR = [{ subjectName: { contains: String(req.query.search), mode: 'insensitive' } }, { subjectCode: { contains: upper(req.query.search), mode: 'insensitive' } }];
  const rows = await prisma.subject.findMany({ where:programWhere(where,req,"branch"), include: subjectInclude, orderBy: [{ semester: 'asc' }, { subjectName: 'asc' }] });
  res.json({ success: true, message: 'Subjects fetched', data: rows.map(subjectShape) });
});
const getSubjectById = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const row = await prisma.subject.findFirst({ where: { tenantId, id: String(req.params.id) }, include: subjectInclude });
  if (!row) throw fail(404, 'Subject not found'); await ensureHodDepartment(req, row.departmentId);
  res.json({ success: true, message: 'Subject fetched', data: subjectShape(row) });
});
const getMySubjects = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const faculty = await prisma.faculty.findFirst({ where: { tenantId, userId: String(req.user.id) } });
  if (!faculty) return res.json({ success: true, message: 'No faculty profile', data: [] });
  const assignments = await prisma.facultyAssignment.findMany({ where: { tenantId, facultyId: faculty.id }, include: assignmentInclude, orderBy: { createdAt: 'desc' } });
  const timetable = await prisma.timetableSlot.findMany({ where: { tenantId, facultyId: faculty.id }, include: { subject: { include: subjectInclude }, branch: true }, orderBy: [{ year: 'asc' }, { section: 'asc' }, { semester: 'asc' }, { subject: { subjectName: 'asc' } }] });
  const seen = new Set(); const subjects = [];
  const appendClass = (subject, cls) => {
    if (!subject) return;
    const key = `${subject.id}:${cls.branchId}:${cls.year}:${cls.semester}:${cls.section || '*'}`;
    if (seen.has(key)) return;
    seen.add(key);
    subjects.push({ ...subjectShape(subject), classKey: key, classBranchId: cls.branchId, classYear: Number(cls.year), classSemester: Number(cls.semester), classSection: cls.section || '' });
  };
  for (const a of assignments) appendClass(a.subject, { branchId: a.branchId, year: a.year, semester: a.semester, section: a.section });
  for (const slot of timetable) appendClass(slot.subject, { branchId: slot.branchId, year: slot.year, semester: slot.semester, section: slot.section });
  const fallback = await prisma.subject.findMany({ where: { tenantId, facultyId: faculty.id }, include: subjectInclude });
  const exactSubjectIds = new Set([...assignments, ...timetable].map((row) => row.subjectId));
  for (const subject of fallback) if (!exactSubjectIds.has(subject.id)) appendClass(subject, { branchId: subject.branchId, year: subject.year, semester: subject.semester, section: '' });
  res.json({ success: true, message: 'Subjects fetched', data: subjects });
});
const createSubject = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const b = req.body || {}; const subjectName = String(b.subjectName || '').trim(); const subjectCode = upper(b.subjectCode);
  if (!subjectName || !subjectCode || !b.department || !b.branch || !validYearSemester(b.year, b.semester)) throw fail(400, 'Missing required subject fields or invalid year/semester');
  await ensureHodDepartment(req, b.department);
  const branch = await getBranchOrFail(tenantId, b.branch);
  if (branch.departmentId !== String(b.department)) throw fail(400, 'Selected branch does not belong to the selected department');
  if (Number(b.year) > branch.totalYears) throw fail(400, 'Year exceeds the branch duration');
  if (!require('../../../utils/programTerms').validTerm(Number(b.year),Number(b.semester),branch.termsPerYear)) throw fail(400, `This program has ${branch.termsPerYear} term(s) per year`);
  const credits = b.credits == null ? 3 : Number(b.credits);
  if (!Number.isInteger(credits) || credits < 0 || credits > 30) throw fail(400, 'Credits must be between 0 and 30');
  let facultyId = null;
  if (b.faculty) { const f = await prisma.faculty.findFirst({ where: { tenantId, id: String(b.faculty), departmentId: branch.departmentId } }); if (!f) throw fail(400, 'Invalid faculty for this department'); facultyId = f.id; }
  try { const row = await prisma.subject.create({ data: { id: newId(), tenantId, subjectName, subjectCode, departmentId: branch.departmentId, branchId: branch.id, year: Number(b.year), semester: Number(b.semester), credits, facultyId }, include: subjectInclude }); res.status(201).json({ success: true, message: 'Subject created', data: subjectShape(row) }); }
  catch (e) { if (e.code === 'P2002') throw fail(409, 'Subject code already exists for this branch and semester'); throw e; }
});
const updateSubject = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const row = await prisma.subject.findFirst({ where: { tenantId, id: String(req.params.id) } });
  if (!row) throw fail(404, 'Subject not found'); await ensureHodDepartment(req, row.departmentId);
  const b = req.body || {}; const data = {};
  if (b.subjectName !== undefined) data.subjectName = String(b.subjectName).trim();
  if (b.subjectCode !== undefined) data.subjectCode = upper(b.subjectCode);
  if (b.credits !== undefined) { const n = Number(b.credits); if (!Number.isInteger(n) || n < 0 || n > 30) throw fail(400, 'Credits must be between 0 and 30'); data.credits = n; }
  let branchId = b.branch === undefined ? row.branchId : String(b.branch);
  let departmentId = b.department === undefined ? row.departmentId : String(b.department);
  if (b.branch !== undefined || b.department !== undefined) { const branch = await getBranchOrFail(tenantId, branchId); if (branch.departmentId !== departmentId) throw fail(400, 'Selected branch does not belong to the selected department'); data.branchId = branch.id; data.departmentId = departmentId; }
  if (b.year !== undefined) data.year = Number(b.year);
  if (b.semester !== undefined) data.semester = Number(b.semester);
  const year = data.year ?? row.year; const semester = data.semester ?? row.semester;
  if (!validYearSemester(year, semester)) throw fail(400, 'Invalid year or semester');
  const branch = await getBranchOrFail(tenantId, branchId); if (year > branch.totalYears) throw fail(400, 'Year exceeds the branch duration');
  if (!require('../../../utils/programTerms').validTerm(Number(year),Number(semester),branch.termsPerYear)) throw fail(400, `This program has ${branch.termsPerYear} term(s) per year`);
  if (b.faculty !== undefined) { if (!b.faculty) data.facultyId = null; else { const f = await prisma.faculty.findFirst({ where: { tenantId, id: String(b.faculty), departmentId } }); if (!f) throw fail(400, 'Invalid faculty for this department'); data.facultyId = f.id; } }
  try { const updated = await prisma.subject.update({ where: { tenantId_id: { tenantId, id: row.id } }, data, include: subjectInclude }); res.json({ success: true, message: 'Subject updated', data: subjectShape(updated) }); }
  catch (e) { if (e.code === 'P2002') throw fail(409, 'Subject code already exists for this branch and semester'); throw e; }
});
const deleteSubject = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const row = await prisma.subject.findFirst({ where: { tenantId, id: String(req.params.id) } });
  if (!row) throw fail(404, 'Subject not found'); await ensureHodDepartment(req, row.departmentId);
  try { await prisma.subject.delete({ where: { tenantId_id: { tenantId, id: row.id } } }); }
  catch (e) { if (e.code === 'P2003' || e.code === 'P2014') throw fail(409, 'Subject is already used by class assignments'); throw e; }
  res.json({ success: true, message: 'Subject deleted', data: {} });
});

// Faculty class assignments
const getAssignments = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const where = { tenantId };
  if (req.user.role === 'hod') where.departmentId = String(req.user.departmentId || '');
  else if (req.query.branch) where.branchId = String(req.query.branch);
  if (req.query.faculty) where.facultyId = String(req.query.faculty);
  const rows = await prisma.facultyAssignment.findMany({ where:programWhere(where,req,"branch"), include: assignmentInclude, orderBy: { createdAt: 'desc' } });
  res.json({ success: true, message: 'Assignments fetched', data: rows.map(assignmentShape) });
});
const createAssignment = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const b = req.body || {}; const { faculty, branch, subject } = b; const section = upper(b.section);
  if (!faculty || !branch || !subject || !section || !validYearSemester(b.year, b.semester)) throw fail(400, 'faculty, branch, valid year, semester, section and subject are required');
  const branchDoc = await getBranchOrFail(tenantId, branch); await ensureHodDepartment(req, branchDoc.departmentId);
  if (Number(b.year) > branchDoc.totalYears || !require('../../../utils/programTerms').validTerm(Number(b.year),Number(b.semester),branchDoc.termsPerYear)) throw fail(400, `Year/term exceeds this ${branchDoc.programType} program's configured structure`);
  const facultyDoc = await prisma.faculty.findFirst({ where: { tenantId, id: String(faculty) } });
  if (!facultyDoc) throw fail(400, 'Invalid faculty');
  if (facultyDoc.departmentId !== branchDoc.departmentId) throw fail(400, 'This faculty member belongs to a different department than the selected branch');
  const subjectDoc = await prisma.subject.findFirst({ where: { tenantId, id: String(subject), branchId: branchDoc.id, departmentId: branchDoc.departmentId, year: Number(b.year), semester: Number(b.semester) } });
  if (!subjectDoc) throw fail(400, 'Selected subject does not match the branch, year and semester');
  try { const row = await prisma.facultyAssignment.create({ data: { id: newId(), tenantId, facultyId: facultyDoc.id, departmentId: branchDoc.departmentId, branchId: branchDoc.id, year: Number(b.year), semester: Number(b.semester), section, subjectId: subjectDoc.id, assignedById: req.user.id }, include: assignmentInclude }); res.status(201).json({ success: true, message: 'Faculty assigned', data: assignmentShape(row) }); }
  catch (e) { if (e.code === 'P2002') throw fail(409, 'This faculty member is already assigned to this subject and class'); throw e; }
});
const deleteAssignment = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const row = await prisma.facultyAssignment.findFirst({ where: { tenantId, id: String(req.params.id) } });
  if (!row) throw fail(404, 'Assignment not found'); await ensureHodDepartment(req, row.departmentId);
  await prisma.facultyAssignment.delete({ where: { tenantId_id: { tenantId, id: row.id } } });
  res.json({ success: true, message: 'Assignment removed', data: {} });
});
const getMyAssignments = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const faculty = await prisma.faculty.findFirst({ where: { tenantId, userId: String(req.user.id) } });
  if (!faculty) return res.json({ success: true, message: 'Assignments fetched', data: [] });
  const rows = await prisma.facultyAssignment.findMany({ where: { tenantId, facultyId: faculty.id }, include: assignmentInclude, orderBy: { createdAt: 'desc' } });
  res.json({ success: true, message: 'Assignments fetched', data: rows.map(assignmentShape) });
});

module.exports = { getDepartments, getPublicDepartments, createDepartment, updateDepartment, deleteDepartment, getBranches, getPublicBranches, createBranch, updateBranch, deleteBranch, getSections, createSection, deleteSection, getSubjects, getSubjectById, getMySubjects, createSubject, updateSubject, deleteSubject, getAssignments, createAssignment, deleteAssignment, getMyAssignments };
