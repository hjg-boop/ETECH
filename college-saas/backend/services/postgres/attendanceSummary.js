const prisma = require("../db/prisma");
const { shape } = require("./operations");

async function attendanceFor(tenantId, studentId) {
  const sessions = await prisma.attendanceSession.findMany({
    where: { tenantId, records: { array_contains: [{ student: studentId }] } },
    select: { records: true, subject: { select: { id: true, subjectName: true, subjectCode: true } } },
  });
  const totals = new Map();
  for (const { records, subject } of sessions) {
    const record = records.find((entry) => entry.student === studentId);
    if (!record) continue;
    const summary = totals.get(subject.id) || { subject: shape(subject), total: 0, present: 0, excused: 0 };
    if (record.status === "excused") { summary.excused += 1; totals.set(subject.id, summary); continue; }
    summary.total += 1;
    if (record.status === "present") summary.present += 1;
    totals.set(subject.id, summary);
  }
  const percent = (present, total) => total ? Math.round(present * 1000 / total) / 10 : 0;
  const subjects = [...totals.values()].map((row) => ({ ...row, percentage: percent(row.present, row.total) }));
  return { subjects, overall: percent(subjects.reduce((sum, row) => sum + row.present, 0), subjects.reduce((sum, row) => sum + row.total, 0)), excused: subjects.reduce((sum, row) => sum + row.excused, 0) };
}

module.exports = { attendanceFor };
