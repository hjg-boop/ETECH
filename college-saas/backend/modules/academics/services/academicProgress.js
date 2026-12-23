const prisma = require('../../../services/db/prisma');
const { fail } = require('../../operations/services/operations');
const { gradeFor } = require('../../../utils/teachingRules');

function snapshot(mark, branch, subject) {
  const grade = gradeFor(mark.total, mark.maxMarks, branch.gradingPolicy);
  return {
    internal: mark.internal, assignment: mark.assignment, lab: mark.lab, examMarks: mark.examMarks,
    total: mark.total, maxMarks: mark.maxMarks, grade: grade.grade, gradePoints: grade.points,
    credits: subject.credits, subjectCode: subject.subjectCode, subjectName: subject.subjectName,
    programType: branch.programType, policy: branch.gradingPolicy,
    passed: mark.total * 100 >= mark.maxMarks * (branch.gradingPolicy?.passPercent ?? 40),
    publishedAt: new Date().toISOString()
  };
}
async function publish(tx, where) {
  const rows = await tx.mark.findMany({ where, include: { subject: true, student: { include: { branch: true } } } });
  for (const mark of rows) {
    await tx.mark.update({ where: { tenantId_id: { tenantId: mark.tenantId, id: mark.id } },
      data: { status: 'published', publishedResult: snapshot(mark, mark.student.branch, mark.subject) } });
  }
  return rows.length;
}
function summarize(rows, branch) {
  const groups = new Map();
  const backlogs = [];
  let totalCredits = 0, totalPoints = 0, totalMarks = 0, maximum = 0;
  for (const row of rows) {
    const value = row.publishedResult;
    if (!value) continue;
    const credits = Number(value.credits ?? 3);
    const group = groups.get(row.semester) || { semester: row.semester, subjects: [], totalCredits: 0, totalPoints: 0 };
    const entry = { ...value, _id: row.id, id: row.id, semester: row.semester,
      subject: { _id: row.subjectId, subjectCode: value.subjectCode, subjectName: value.subjectName, credits } };
    group.subjects.push(entry);
    group.totalCredits += credits;
    group.totalPoints += credits * Number(value.gradePoints || 0);
    groups.set(row.semester, group);
    totalCredits += credits;
    totalPoints += credits * Number(value.gradePoints || 0);
    totalMarks += value.total;
    maximum += value.maxMarks;
    if (!value.passed) backlogs.push(entry);
  }
  const round = n => Number(n.toFixed(2));
  return {
    semesters: [...groups.values()].sort((a,b) => a.semester-b.semester).map(g => ({ ...g, sgpa: g.totalCredits ? round(g.totalPoints/g.totalCredits) : 0 })),
    cgpa: totalCredits ? round(totalPoints/totalCredits) : null,
    percentage: maximum ? round(totalMarks/maximum*100) : null,
    backlogs, eligible: rows.length > 0 && backlogs.length <= (branch.gradingPolicy?.maxBacklogs ?? 0),
    maxBacklogs: branch.gradingPolicy?.maxBacklogs ?? 0, programType: branch.programType,
    mode: branch.gradingPolicy?.mode || 'percentage', termsPerYear: branch.termsPerYear
  };
}
async function studentFor(req, studentId, db = prisma) {
  const tenantId = req.user.tenantId;
  const where = { tenantId, ...(req.user.role === 'student' ? { userId: req.user.id } : { id: studentId }) };
  if (req.user.role !== 'student' && !studentId) throw fail(400, 'Choose a student');
  const student = await db.student.findFirst({ where, include: { branch: true, user: { select: { name: true } } } });
  if (!student) throw fail(404, 'Student not found');
  if (req.user.role === 'admin' || req.user.role === 'student') return student;
  if (req.user.role === 'parent') {
    if (await db.parentChild.findFirst({ where: { tenantId, parentId: req.user.id, studentId: student.id } })) return student;
    throw fail(403, 'This student is not linked to your account');
  }
  if (req.user.role === 'hod' && req.user.departmentId === student.branch.departmentId) return student;
  if (req.user.role === 'faculty') {
    const faculty = await db.faculty.findFirst({ where: { tenantId, userId: req.user.id } });
    if (faculty && await db.facultyAssignment.findFirst({ where: { tenantId, facultyId: faculty.id, branchId: student.branchId, year: student.year, semester: student.semester, section: student.section } })) return student;
  }
  const grants = await require('../../workforce/services/workspaceGrants').effectiveWorkspaces(tenantId, req.user.id);
  if (grants.has('examination_cell')) return student;
  throw fail(403, 'Access to this student is required');
}
async function progress(student, db = prisma) {
  const rows = await db.mark.findMany({ where: { tenantId: student.tenantId, studentId: student.id, OR:[{publishedResult: { not: require('@prisma/client').Prisma.DbNull }},{status:"published"}] }, include:{subject:true},orderBy: [{ semester: 'asc' }, { subjectId: 'asc' }] });
  for (const row of rows) {
    if (!row.publishedResult) row.publishedResult = {
      ...snapshot(row,student.branch,row.subject),grade:row.grade,gradePoints:row.gradePoints,
      passed:(row.gradePoints || 0)>0,publishedAt:row.updatedAt.toISOString()
    };
  }
  return summarize(rows, student.branch);
}
module.exports = { snapshot, publish, summarize, studentFor, progress };
