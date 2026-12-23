const prisma = require("../../../services/db/prisma");
const { shape } = require("../../operations/services/operations");
const {balanceIndex,sessionCovered}=require("./attendanceBalance");
const isAttended = status => ["present", "late"].includes(status);
const known = status => ["present", "late", "absent", "excused"].includes(status);
const ymd = date => new Date(date).toISOString().slice(0,10);

// Count each student/day/period once even if an old duplicate class session exists.
function dailySummaries(sessions) {
  const groups = new Map(),importedDays=new Set();
  for (const session of sessions) for (const record of session.records || []) {
    if (!record.student || !known(record.status)) continue;
    const date = ymd(session.date), key = date + ":" + record.student;
    if (!groups.has(key)) groups.set(key, { studentId: record.student, date, periods: new Map() });
    if(session.source==="import")importedDays.add(key);
    const periods = groups.get(key).periods;
    const old = periods.get(session.periodNumber);
    const rank = { absent: 0, excused: 1, late: 2, present: 3 };
    if (!old || rank[record.status] > rank[old]) periods.set(session.periodNumber, record.status);
  }
  return [...groups.values()].map(({ studentId,date,periods }) => {
    const ordered = [...periods.entries()].sort((a,b)=>a[0]-b[0]);
    const present = ordered.filter(([,status])=>isAttended(status)).length;
    const absent = ordered.filter(([,status])=>status==="absent").length;
    const late = ordered.filter(([,status])=>status==="late").length;
    const excused = ordered.filter(([,status])=>status==="excused").length;
    const firstPresentPeriod = ordered.find(([,status])=>isAttended(status))?.[0] ?? null;
    const arrivedLate = late > 0 || (firstPresentPeriod !== null && ordered.some(([p,s])=>p<firstPresentPeriod && s==="absent"));
    const status = arrivedLate ? "late" : present && absent ? "partial" : present ? "present" : absent ? "absent" : "excused";
    return {studentId,date,held:present+absent,present,absent,late,excused,status,firstPresentPeriod,periods:ordered.map(([period,status])=>({period,status})),imported:importedDays.has(date+":"+studentId)};
  });
}
async function attendanceFor(tenantId, studentId) {
  const [sessions,balances] = await Promise.all([prisma.attendanceSession.findMany({
    where: { tenantId, records: { array_contains: [{ student: studentId }] } },
    select: { date:true, periodNumber:true,source:true,subjectId:true,year:true,semester:true, records: true, subject: { select: { id: true, subjectName: true, subjectCode: true } } },
  }),prisma.attendanceOpeningBalance.findMany({where:{tenantId,studentId},include:{subject:{select:{id:true,subjectCode:true,subjectName:true}}}})]);
  const totals = new Map(),index=balanceIndex(balances);
  for (const session of sessions) {
    const {records,subject}=session;
    if(sessionCovered(index,session,studentId))continue;
    const record = records.find((entry) => entry.student === studentId);
    if (!record || !known(record.status)) continue;
    const summary = totals.get(subject.id) || { subject: shape(subject), total: 0, present: 0, excused: 0, openingHeld:0, openingAttended:0, importedPeriods:0 };
    if(session.source==="import")summary.importedPeriods++;
    if (record.status === "excused") summary.excused += 1;
    else { summary.total += 1; if (isAttended(record.status)) summary.present += 1; }
    totals.set(subject.id, summary);
  }
  for(const b of balances){
    const summary=totals.get(b.subjectId)||{subject:shape(b.subject),total:0,present:0,excused:0,openingHeld:0,openingAttended:0,importedPeriods:0};
    summary.total+=b.classesHeld;summary.present+=b.classesAttended;summary.openingHeld+=b.classesHeld;summary.openingAttended+=b.classesAttended;
    totals.set(b.subjectId,summary);
  }
  const percent = (present, total) => total ? Math.round(present * 1000 / total) / 10 : 0;
  const subjects = [...totals.values()].map((row) => ({ ...row, percentage: percent(row.present, row.total) }));
  const days = dailySummaries(sessions.filter(s=>!sessionCovered(index,s,studentId)).map(s=>({...s,records:s.records.filter(r=>r.student===studentId)}))).sort((a,b)=>b.date.localeCompare(a.date));
  return { subjects, openingBalances:balances.map(b=>({subject:shape(b.subject),classesHeld:b.classesHeld,classesAttended:b.classesAttended,rangeStart:b.rangeStart?ymd(b.rangeStart):null,rangeEnd:ymd(b.rangeEnd)})), overall: percent(subjects.reduce((sum, row) => sum + row.present, 0), subjects.reduce((sum, row) => sum + row.total, 0)), excused: subjects.reduce((sum, row) => sum + row.excused, 0), days: days.slice(0,90).map(({studentId,...day})=>day) };
}
module.exports = { attendanceFor,dailySummaries,isAttended,known };
