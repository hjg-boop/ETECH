const {programWhere}=require("../../../utils/programFilter");
'use strict';
const asyncHandler = require('express-async-handler');
const crypto = require('crypto');
const prisma = require('../../../services/db/prisma');
const { serializable } = require('../../operations/services/operations');
const { getAlerts } = require('../../../services/messaging');
const dayFlow=require('../../attendance/services/attendanceDayFlow');
const {dailySummaries,isAttended,known}=require('../../attendance/services/attendanceSummary');

const id = () => crypto.randomBytes(12).toString('hex');
const fail = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const tenantOf = (req) => { const t = String(req.tenant?._id || ''); if (!t) throw fail(404, 'College context is missing'); return t; };
const userIdOf = (req) => String(req.user?._id || req.user?.id || '');
const validYearSemester = (year, semester) => Number.isInteger(Number(year)) && Number(year) >= 1 && Number(year) <= 8 && Number.isInteger(Number(semester)) && Number(semester) >= 1 && Number(semester) <= 24;
const dateOnly = (value) => new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`);
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EXAM_TYPES = new Set(['Mid 1', 'Mid 2', 'Internal', 'Semester', 'Practical']);
const { gradeFor, validDate } = require('../../../utils/teachingRules');
const legacy = (row) => row ? { ...row, _id: row.id } : row;
const studentInclude = { user: { select: { id: true, name: true, email: true, phone: true } }, branch: true };
const subjectBranchInclude = { subject: true, branch: true };
const timetableInclude = { subject: true, branch: true, faculty: { include: { user: { select: { id: true, name: true, email: true } } } } };
const examInclude = { subject: true, branch: true };
const shapeTimetable = (r) => r ? { ...legacy(r), subject: legacy(r.subject), branch: legacy(r.branch), faculty: r.faculty ? { ...legacy(r.faculty), user: legacy(r.faculty.user) } : null } : r;
const shapeExam = (r) => r ? { ...legacy(r), subject: legacy(r.subject), branch: legacy(r.branch) } : r;
const shapeStudent = (r) => r ? { ...legacy(r), user: legacy(r.user), branch: legacy(r.branch) } : r;

async function branchOrFail(tenantId, branchId, req) {
  const branch = await prisma.branch.findFirst({ where: { tenantId, id: String(branchId) }, include: { department: true } });
  if (!branch) throw fail(400, 'Invalid branch');
  if (!req.examinationCell && req.user?.role === 'hod' && String(req.user.departmentId || req.user.department?._id || req.user.department || '') !== branch.departmentId) throw fail(403, 'You can only access your own department');
  return branch;
}
async function facultyProfile(tenantId, req) {
  const faculty = await prisma.faculty.findFirst({ where: { tenantId, userId: userIdOf(req) }, include: { user: true } });
  if (!faculty) throw fail(403, 'Faculty profile not found');
  return faculty;
}
async function facultyCanTeach(tenantId, facultyId, cls, subjectId) {
  const scope = { tenantId, facultyId, branchId: cls.branchId, year: Number(cls.year), semester: Number(cls.semester) };
  const section = String(cls.section || 'A').trim().toUpperCase();
  if (await prisma.facultyAssignment.findFirst({ where: { ...scope, section, ...(subjectId ? { subjectId: String(subjectId) } : {}) }, select: { id: true } })) return true;
  if (subjectId && await prisma.subject.findFirst({ where: { tenantId, id: String(subjectId), branchId: cls.branchId, year: Number(cls.year), semester: Number(cls.semester), facultyId }, select: { id: true } })) return true;
  return Boolean(await prisma.timetableSlot.findFirst({ where: { ...scope, section, ...(subjectId ? { subjectId: String(subjectId) } : {}) }, select: { id: true } }));
}
async function subjectOrFail(tenantId, subjectId, branchId, year, semester) {
  const subject = await prisma.subject.findFirst({ where: { tenantId, id: String(subjectId), branchId: String(branchId), year: Number(year), semester: Number(semester) } });
  if (!subject) throw fail(400, 'Invalid subject for this branch, year and semester');
  return subject;
}
async function requireFacultyAssignment(req, tenantId, faculty, cls, subjectId) {
  if (!(await facultyCanTeach(tenantId, faculty.id, cls, subjectId))) throw fail(403, 'You are not assigned to teach this subject for this class');
}
async function requireAttendanceTeacher(tenantId, faculty, cls, subjectId, date, periodNumber) {
  const assignment = await prisma.facultyAssignment.findFirst({ where: { tenantId, facultyId: faculty.id, branchId: cls.branchId, year: cls.year, semester: cls.semester, section: cls.section, subjectId }, select: { id: true } });
  if (assignment) return true;
  const assignedSubject = await prisma.subject.findFirst({ where: { tenantId, id: subjectId, branchId: cls.branchId, year: cls.year, semester: cls.semester, facultyId: faculty.id }, select: { id: true } });
  if (assignedSubject) return true;
  const day = DAY_NAMES[dateOnly(date).getUTCDay()];
  const slot = await prisma.timetableSlot.findFirst({ where: { tenantId, facultyId: faculty.id, branchId: cls.branchId, year: cls.year, semester: cls.semester, section: cls.section, subjectId, day, periodNumber: Number(periodNumber) } });
  if (!slot) throw fail(403, 'You are not assigned to teach this subject for this class');
  return true;
}

// Attendance
const getCurrentClass = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const faculty = await facultyProfile(tenantId, req);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((part) => [part.type, part.value]));
  const day = parts.weekday; const hhmm = `${parts.hour}:${parts.minute}`;
  const slots = await prisma.timetableSlot.findMany({ where: { tenantId, facultyId: faculty.id, day }, include: timetableInclude, orderBy: { periodNumber: 'asc' } });
  const active = slots.find((s) => s.startTime <= hhmm && hhmm <= s.endTime);
  if (!active) return res.json({ success: true, message: 'No active class right now', data: { active: false, todaySlots: slots.map(shapeTimetable), serverTime: hhmm } });
  const students = await prisma.student.findMany({ where: { tenantId, branchId: active.branchId, year: active.year, semester: active.semester, section: active.section, studentStatus: { in: ["active", "detained"] } }, include: studentInclude, orderBy: { rollNumber: 'asc' } });
  const summary=await dayFlow.describe(prisma,tenantId,dayFlow.classOf(active),active.subjectId,dateOnly(dayFlow.localClock().day),active.periodNumber,students,userIdOf(req));
  res.json({ success: true, message: 'Current class fetched', data: { active: true, slot: shapeTimetable(active), students: students.map(shapeStudent), todaySlots:slots.map(shapeTimetable), summary, alreadyMarked:summary.sessionExists, serverTime: hhmm } });
});
const getRoster = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const { branch, year, semester, section } = req.query;
  if (!branch || !validYearSemester(year, semester)) throw fail(400, 'branch, valid year and semester are required');
  const b = await branchOrFail(tenantId, branch, req);
  if (req.user.role === 'faculty') { const f = await facultyProfile(tenantId, req); if (!(await facultyCanTeach(tenantId, f.id, { branchId: b.id, year, semester, section: section || 'A' }))) throw fail(403, 'You are not assigned to this class'); }
  const students = await prisma.student.findMany({ where: { tenantId, branchId: b.id, year: Number(year), semester: Number(semester), studentStatus:{in:["active","detained"]}, ...(section ? { section: String(section) } : {}) }, include: studentInclude, orderBy: { rollNumber: 'asc' } });
  res.json({ success: true, message: 'Roster fetched', data: students.map(shapeStudent) });
});
const getAttendanceSession = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const q = req.query;
  if (!q.branchId || !q.subjectId || !validYearSemester(q.year, q.semester) || !q.section || !q.periodNumber || !validDate(q.date)) throw fail(400, 'branchId, subjectId, year, semester, section, periodNumber and valid date are required');
  const branch = await branchOrFail(tenantId, q.branchId, req); const subject = await subjectOrFail(tenantId, q.subjectId, branch.id, q.year, q.semester);
  const faculty = await facultyProfile(tenantId, req); const cls = { branchId: branch.id, year: Number(q.year), semester: Number(q.semester), section: String(q.section).trim().toUpperCase() };
  await requireAttendanceTeacher(tenantId, faculty, cls, subject.id, q.date, q.periodNumber);
  const students=await prisma.student.findMany({where:{tenantId,...cls,studentStatus:{in:['active','detained']}},select:{id:true,rollNumber:true},orderBy:{rollNumber:'asc'}});
  const data=await dayFlow.describe(prisma,tenantId,cls,subject.id,dateOnly(q.date),Number(q.periodNumber),students,userIdOf(req));
  res.json({success:true,message:'Attendance session fetched',data});
});
const identifyAttendanceCard=asyncHandler(async(req,res)=>{
 const tenantId=tenantOf(req),{studentId,code,branch,year,semester,section,subject}=req.body||{};
 if(!subject||!branch||!Number.isInteger(Number(year))||!Number.isInteger(Number(semester))) throw fail(400,'Class details required');
 if(!require('../../../utils/cardCode').verifyCard('student',String(studentId||''),String(code||''))) throw fail(400,'Invalid student card');
 const b=await branchOrFail(tenantId,branch,req);
 const faculty=await facultyProfile(tenantId,req);
 if(!(await facultyCanTeach(tenantId,faculty.id,{branchId:b.id,year,semester,section},subject))) throw fail(403,'Class not assigned');
 const student=await prisma.student.findFirst({where:{tenantId,id:studentId,branchId:b.id,year:Number(year),semester:Number(semester),section:String(section||'A').toUpperCase(),studentStatus:'active'},select:{id:true,rollNumber:true}});
 if(!student) throw fail(404,'Student not in this class');
 res.json({success:true,data:student});
});
const markAttendance = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const b = req.body || {}; const records = b.records;
  if (!Array.isArray(records) || !records.length) throw fail(400, 'At least one attendance record is required');
  if (!b.branch || !b.subject || !validYearSemester(b.year, b.semester) || !validDate(b.date)) throw fail(400, 'Invalid attendance session details');
  const branch = await branchOrFail(tenantId, b.branch, req); const section = String(b.section || 'A').trim().toUpperCase(); const subject = await subjectOrFail(tenantId, b.subject, branch.id, b.year, b.semester);
  const faculty = await facultyProfile(tenantId, req); const cls = { branchId: branch.id, year: Number(b.year), semester: Number(b.semester), section };
  await requireAttendanceTeacher(tenantId, faculty, cls, subject.id, b.date, b.periodNumber || 1);
  const ids = records.map((r) => String(r.student || ''));
  if (ids.some((v) => !/^[a-f0-9]{24}$/i.test(v)) || new Set(ids).size !== ids.length || records.some((r) => !['present', 'absent','late','excused'].includes(String(r.status).toLowerCase()))) throw fail(400, 'Attendance records must have unique student IDs and valid statuses');
  const validStudents = await prisma.student.findMany({ where: { tenantId, id: { in: ids }, ...cls, studentStatus:{in:['active','detained']} }, select: { id: true } });
  if (validStudents.length !== ids.length) throw fail(400, 'Attendance includes a student outside this class');
  const date = dateOnly(b.date); const periodNumber = Number(b.periodNumber || 1);
  if (!Number.isInteger(periodNumber) || periodNumber < 1) throw fail(400, 'Invalid period number');
  if(dayFlow.dayKey(date)>dayFlow.localClock().day) throw fail(400,'Future attendance cannot be marked');
  const alerts=await getAlerts(), actor=userIdOf(req);
  const key = { tenantId, ...cls, subjectId: subject.id, date, periodNumber };
  const where = { tenantId_branchId_year_semester_section_subjectId_date_periodNumber: key };
  const saved=await serializable(async tx=>{
    if(await require('../../attendance/services/attendanceBalance').overlap(tx,tenantId,key,ids))throw fail(409,'This date is covered by an imported attendance opening balance');
    const existing=await tx.attendanceSession.findUnique({where});
    if(existing&&(existing.source!=='live'||existing.markedById!==actor)) throw fail(409,'This attendance session was recorded by another authorized person');
    if(b.expectedUpdatedAt!==undefined&&(existing?.updatedAt?.toISOString()||null)!==b.expectedUpdatedAt) throw fail(409,'Attendance changed. Reload before saving.');
    const excusedRows=await tx.studentLeaveRequest.findMany({where:{tenantId,studentId:{in:ids},status:'approved',startDate:{lte:date},endDate:{gte:date}},select:{studentId:true}});
    const excusedStudents=new Set(excusedRows.map(r=>r.studentId));
    const before=new Map((existing?.records||[]).map(r=>[r.student,r.status]));
    const after=new Map(before);
    for(const r of records){
      const sid=String(r.student),requested=String(r.status).toLowerCase();
      if(['late','excused'].includes(requested)&&requested!==before.get(sid)&&!(requested==='excused'&&excusedStudents.has(sid))) throw fail(400,'Late and excused attendance must be approved');
      after.set(sid,excusedStudents.has(sid)?'excused':requested);
    }
    const payload=[...after].map(([student,status])=>({student,status}));
    const session=existing?await tx.attendanceSession.update({where,data:{records:payload}}):await tx.attendanceSession.create({data:{...key,id:id(),markedById:actor,records:payload}});
    const changes=payload.filter(r=>before.get(r.student)!==r.status).map(r=>({studentId:r.student,from:before.get(r.student)||null,to:r.status}));
    if(changes.length) await dayFlow.audit(tx,tenantId,actor,'Attendance marked',session.id,{changes});
    await dayFlow.reconcile(tx,tenantId,cls,date,alerts,actor);
    return tx.attendanceSession.findUnique({where});
  });
  res.json({success:true,message:'Attendance updated successfully.',data:legacy(saved)});
});
const reviewLateArrival=asyncHandler(async(req,res)=>{
  const tenantId=tenantOf(req);
  if(!['approve','reject'].includes(req.body?.decision)) throw fail(400,'Choose approve or reject');
  await serializable(tx=>dayFlow.decision(tx,tenantId,String(req.params.id),userIdOf(req),req.body.decision==='approve'));
  res.json({success:true,message:'Late arrival reviewed'});
});
const getStudentAttendance = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); let studentId = String(req.params.studentId || '');
  if (req.user.role === 'student') { const me = await prisma.student.findFirst({ where: { tenantId, userId: userIdOf(req) } }); if (!me) return res.json({ success: true, message: 'Attendance fetched', data: { overall: 0, subjects: [] } }); studentId = me.id; }
  const student = await prisma.student.findFirst({ where: { tenantId, id: studentId }, include: { branch: true } });
  if (!student) throw fail(404, 'Student not found');
  if (req.user.role === 'hod' && student.branch.departmentId !== String(req.user.departmentId || req.user.department?._id || req.user.department || '')) throw fail(403, 'Not authorized to view this student');
  if (req.user.role === 'faculty') { const f = await facultyProfile(tenantId, req); if (!(await facultyCanTeach(tenantId, f.id, { branchId: student.branchId, year: student.year, semester: student.semester, section: student.section }))) throw fail(403, 'You do not teach this student'); }
  const { attendanceFor } = require("../../attendance/services/attendanceSummary");
  res.json({ success: true, message: 'Attendance fetched', data: await attendanceFor(tenantId, student.id) });
});
const getDepartmentOverview = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); let branchWhere = { tenantId };
  if (req.user.role === 'hod') {const dep=req.user.departmentId||req.user.department?._id||req.user.department;if(!dep)throw fail(403,'No department assigned');branchWhere.departmentId=String(dep);}
  else if (req.query.department) branchWhere.departmentId = String(req.query.department);
  const branches = await prisma.branch.findMany({ where:programWhere(branchWhere,req,""), select: { id: true } }); const branchIds = branches.map((b) => b.id);
  const start=dateOnly(dayFlow.localClock().day);
  const [todaySessions, allSessions, balances] = await Promise.all([prisma.attendanceSession.findMany({ where: { tenantId, branchId: { in: branchIds }, date: start } }), prisma.attendanceSession.findMany({ where: { tenantId, branchId: { in: branchIds } } }),prisma.attendanceOpeningBalance.findMany({where:{tenantId,subject:{branchId:{in:branchIds}}}})]);
  const todayDays=dailySummaries(todaySessions);
  const presentToday=todayDays.filter(d=>d.present>0).length, absentToday=todayDays.filter(d=>d.status==='absent').length;
  const counts=require('../../attendance/services/attendanceBalance').countAttendance(allSessions,balances);
  const threshold = 75; const low = [...counts.entries()].filter(([, c]) => c.total && (c.present / c.total) * 100 < threshold);
  const lowStudents = await prisma.student.findMany({ where: { tenantId, id: { in: low.map(([sid]) => sid) } }, include: studentInclude });
  const dayStudents=await prisma.student.findMany({where:{tenantId,id:{in:todayDays.map(d=>d.studentId)},branchId:{in:branchIds}},select:{id:true,rollNumber:true,user:{select:{name:true}},branch:{select:{code:true,programType:true}},year:true,section:true},orderBy:{rollNumber:'asc'}});
  const byStudent=new Map(todayDays.map(d=>[d.studentId,d]));
  const dailyStudents=dayStudents.map(s=>({...s,...byStudent.get(s.id)}));
  const lowAttendanceStudents = lowStudents.map((s) => ({ student: shapeStudent(s), percentage: Math.round((counts.get(s.id).present / counts.get(s.id).total) * 1000) / 10, openingHeld:counts.get(s.id).openingHeld }));
  res.json({ success: true, message: 'Attendance overview fetched', data: { presentToday, absentToday, lateToday:todayDays.filter(d=>d.status==='late').length, partialToday:todayDays.filter(d=>d.status==='partial').length, excusedToday:todayDays.filter(d=>d.status==='excused').length, threshold, lowAttendanceStudents, dailyStudents } });
});

// Timetable
const getTimetable = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const q = req.query; const where = { tenantId };
  if (req.user.role === 'hod') {
    const departmentId = req.user.departmentId || req.user.department?._id || req.user.department;
    if (!departmentId) throw fail(403, 'No department is assigned to your account');
    where.branch = { departmentId };
  }
  if (q.branch) { const b = await branchOrFail(tenantId, q.branch, req); where.branchId = b.id; }
  if (q.year) where.year = Number(q.year); if (q.semester) where.semester = Number(q.semester); if (q.section) where.section = String(q.section);
  const rows = await prisma.timetableSlot.findMany({ where:programWhere(where,req,"branch"), include: timetableInclude, orderBy: [{ day: 'asc' }, { periodNumber: 'asc' }] });
  res.json({ success: true, message: 'Timetable fetched', data: rows.map(shapeTimetable) });
});
const getMyTimetable = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); let where = { tenantId };
  if (req.user.role === 'student') { const s = await prisma.student.findFirst({ where: { tenantId, userId: userIdOf(req) } }); if (!s) return res.json({ success: true, message: 'Timetable fetched', data: [] }); Object.assign(where, { branchId: s.branchId, year: s.year, semester: s.semester, section: s.section }); }
  else if (req.user.role === 'faculty') { const f = await facultyProfile(tenantId, req); where.facultyId = f.id; }
  else return res.json({ success: true, message: 'Timetable fetched', data: [] });
  const rows = await prisma.timetableSlot.findMany({ where, include: timetableInclude, orderBy: [{ day: 'asc' }, { periodNumber: 'asc' }] });
  res.json({ success: true, message: 'Timetable fetched', data: rows.map(shapeTimetable) });
});
const upsertSlot = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const b = req.body || {}; const { branch, year, semester, day, periodNumber, startTime, endTime, subject, faculty } = b; const section = String(b.section || 'A').trim().toUpperCase();
  const period = Number(periodNumber);
  if (!branch || !validYearSemester(year, semester) || !Number.isInteger(period) || period < 1 || period > 30 ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime || '') || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime || '') ||
    startTime >= endTime || !subject || !faculty || !section || section.length > 30 ||
    (b.room != null && (typeof b.room !== 'string' || b.room.trim().length > 60))) throw fail(400, 'Check the timetable fields and choose a valid time range');
  const validDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  if (!validDays.includes(day)) throw fail(400, 'Invalid timetable day');
  const br = await branchOrFail(tenantId, branch, req);
  await subjectOrFail(tenantId, subject, br.id, year, semester);
  const room = b.room?.trim() || null;
  const cls = { branchId: br.id, year: Number(year), semester: Number(semester), section };
  const key = { tenantId, ...cls, day, periodNumber: period };
  const row = await serializable(async (tx) => {
    const teacher = await tx.faculty.findFirst({
      where: { tenantId, id: String(faculty), departmentId: br.departmentId, user: { status: 'active' } },
      select: { id: true },
    });
    if (!teacher) throw fail(400, 'Choose an active faculty member from this department');
    const existing = await tx.timetableSlot.findUnique({ where: { tenantId_branchId_year_semester_section_day_periodNumber: key }, select: { id: true } });
    const overlapping = await tx.timetableSlot.findMany({
      where: { tenantId, day, ...(existing && { id: { not: existing.id } }),
        startTime: { lt: endTime }, endTime: { gt: startTime },
        OR: [cls, { facultyId: teacher.id }, ...(room ? [{ room: { equals: room, mode: 'insensitive' } }] : [])] },
      select: { branchId: true, year: true, semester: true, section: true, facultyId: true, room: true },
    });
    const problems = [];
    if (overlapping.some((slot) => Object.keys(cls).every((field) => slot[field] === cls[field]))) problems.push('This class already has a lesson at that time.');
    if (overlapping.some((slot) => slot.facultyId === teacher.id)) problems.push('The selected faculty member is already teaching at that time.');
    if (room && overlapping.some((slot) => slot.room?.toLowerCase() === room.toLowerCase())) problems.push('The selected room is already in use at that time.');
    if (problems.length) throw fail(409, problems.join(' '));

    const data = { startTime, endTime, subjectId: String(subject), facultyId: teacher.id, room };
    if (existing) return tx.timetableSlot.update({ where: { id: existing.id }, data, include: timetableInclude });
    return tx.timetableSlot.create({ data: { id: id(), ...key, ...data }, include: timetableInclude });
  });
  res.status(201).json({ success: true, message: 'Timetable slot saved', data: shapeTimetable(row) });
});
const deleteSlot = asyncHandler(async (req, res) => { const tenantId = tenantOf(req); const row = await prisma.timetableSlot.findFirst({ where: { tenantId, id: String(req.params.id) }, include: { branch: true } }); if (!row) throw fail(404, 'Slot not found'); await branchOrFail(tenantId, row.branchId, req); await prisma.timetableSlot.delete({ where: { tenantId_id: { tenantId, id: row.id } } }); res.json({ success: true, message: 'Slot removed', data: {} }); });

// Exams
const getExams = asyncHandler(async (req, res) => { const tenantId = tenantOf(req); const q = req.query; const where = { tenantId }; if (q.branch) { const b = await branchOrFail(tenantId, q.branch, req); where.branchId = b.id; } if (q.year) where.year = Number(q.year); if (q.semester) where.semester = Number(q.semester); if (q.subject) where.subjectId = String(q.subject); const rows = await prisma.exam.findMany({ where:programWhere(where,req,"branch"), include: examInclude, orderBy: { date: 'asc' } }); res.json({ success: true, message: 'Exams fetched', data: rows.map(shapeExam) }); });
const getMyExams = asyncHandler(async (req, res) => { const tenantId = tenantOf(req); const s = await prisma.student.findFirst({ where: { tenantId, userId: userIdOf(req) } }); if (!s) return res.json({ success: true, message: 'Exams fetched', data: [] }); const start=dateOnly(dayFlow.localClock().day); const rows = await prisma.exam.findMany({ where: { tenantId, branchId: s.branchId, year: s.year, semester: s.semester, date: { gte: start } }, include: examInclude, orderBy: { date: 'asc' } }); res.json({ success: true, message: 'Exams fetched', data: rows.map(shapeExam) }); });
const createExam = asyncHandler(async (req, res) => { const tenantId = tenantOf(req); const b = req.body || {}; if (!b.name || !EXAM_TYPES.has(String(b.examType)) || !b.subject || !b.branch || !validYearSemester(b.year, b.semester) || !validDate(String(b.date || '').slice(0, 10))) throw fail(400, 'Missing or invalid required exam fields'); const br = await branchOrFail(tenantId, b.branch, req); const sub = await subjectOrFail(tenantId, b.subject, br.id, b.year, b.semester); const maxMarks = b.maxMarks == null ? 100 : Number(b.maxMarks); const durationMinutes = b.durationMinutes == null ? 180 : Number(b.durationMinutes); if (!(maxMarks > 0) || !(durationMinutes > 0)) throw fail(400, 'maxMarks and durationMinutes must be positive'); const row = await prisma.exam.create({ data: { id: id(), tenantId, name: String(b.name).trim(), examType: String(b.examType), subjectId: sub.id, branchId: br.id, year: Number(b.year), semester: Number(b.semester), date: dateOnly(b.date), time: b.time || null, room: b.room || null, durationMinutes, maxMarks, createdById: userIdOf(req) }, include: examInclude }); res.status(201).json({ success: true, message: 'Exam scheduled', data: shapeExam(row) }); });
const updateExam = asyncHandler(async (req, res) => { const tenantId = tenantOf(req); const row = await prisma.exam.findFirst({ where: { tenantId, id: String(req.params.id) } }); if (!row) throw fail(404, 'Exam not found'); await branchOrFail(tenantId, row.branchId, req); const b = req.body || {}; const data = {}; for (const k of ['name', 'examType', 'time', 'room']) if (b[k] !== undefined) { if (k === 'examType' && !EXAM_TYPES.has(String(b[k]))) throw fail(400, 'Invalid exam type'); data[k] = b[k] == null ? null : String(b[k]); } if (b.date !== undefined) { if (!validDate(String(b.date).slice(0, 10))) throw fail(400, 'Invalid exam date'); data.date = dateOnly(b.date); } if (b.maxMarks !== undefined) { data.maxMarks = Number(b.maxMarks); if (!(data.maxMarks > 0)) throw fail(400, 'maxMarks must be positive'); } if (b.durationMinutes !== undefined) { data.durationMinutes = Number(b.durationMinutes); if (!(data.durationMinutes > 0)) throw fail(400, 'durationMinutes must be positive'); } const updated = await serializable(async (tx) => {
    if (data.date && row.registrationDeadline && data.date < row.registrationDeadline) throw fail(409, 'Close or move the registration deadline before rescheduling');
    if (['date', 'time', 'durationMinutes'].some((key) => key in data)) {
      const current = await tx.exam.findUnique({
        where: { tenantId_id: { tenantId, id: row.id } }, select: { _count: { select: { seats: true, invigilators: true } } },
      });
      if (!current) throw fail(404, 'Exam not found');
      if (current._count.seats || current._count.invigilators) throw fail(409, 'Remove assigned seats and invigilators before rescheduling');
    }
    return tx.exam.update({ where: { tenantId_id: { tenantId, id: row.id } }, data, include: examInclude });
  }); res.json({ success: true, message: 'Exam updated', data: shapeExam(updated) }); });
const deleteExam = asyncHandler(async (req, res) => { const tenantId = tenantOf(req); const row = await prisma.exam.findFirst({ where: { tenantId, id: String(req.params.id) } }); if (!row) throw fail(404, 'Exam not found'); await branchOrFail(tenantId, row.branchId, req); await prisma.exam.delete({ where: { tenantId_id: { tenantId, id: row.id } } }); res.json({ success: true, message: 'Exam deleted', data: {} }); });

// Marks and semester results
const getMarksSheet = asyncHandler(async (req, res) => { const tenantId = tenantOf(req); const q = req.query; if (!q.subject || !q.branch || !validYearSemester(q.year, q.semester)) throw fail(400, 'subject, branch, year and semester are required'); const br = await branchOrFail(tenantId, q.branch, req); const sub = await subjectOrFail(tenantId, q.subject, br.id, q.year, q.semester); const cls = { branchId: br.id, year: Number(q.year), semester: Number(q.semester), ...(q.section ? { section: String(q.section).trim().toUpperCase() } : {}) }; if (req.user.role === 'faculty') { const f = await facultyProfile(tenantId, req); await requireFacultyAssignment(req, tenantId, f, { ...cls, section: cls.section || 'A' }, sub.id); } const students = await prisma.student.findMany({ where: { tenantId, ...cls }, include: studentInclude, orderBy: { rollNumber: 'asc' } }); const marks = await prisma.mark.findMany({ where: { tenantId, subjectId: sub.id, semester: Number(q.semester), studentId: { in: students.map((s) => s.id) } } }); const byId = new Map(marks.map((m) => [m.studentId, legacy(m)])); res.json({ success: true, message: 'Marks sheet fetched', data: students.map((s) => ({ student: shapeStudent(s), marks: byId.get(s.id) || null })) }); });
const upsertMarks = asyncHandler(async (req, res) => { const tenantId = tenantOf(req); const b = req.body || {}; if (!b.student || !b.subject || !b.semester) throw fail(400, 'student, subject and semester are required'); const student = await prisma.student.findFirst({ where: { tenantId, id: String(b.student) }, include: { branch: true } }); if (!student) throw fail(404, 'Student not found'); const semester = Number(b.semester); if (semester !== student.semester || !Number.isInteger(semester)) throw fail(400, 'Semester does not match the student current semester'); const subject = await subjectOrFail(tenantId, b.subject, student.branchId, student.year, semester); if (req.user.role === 'faculty') { const f = await facultyProfile(tenantId, req); await requireFacultyAssignment(req, tenantId, f, { branchId: student.branchId, year: student.year, semester, section: student.section }, subject.id); } const existing = await prisma.mark.findFirst({ where: { tenantId, studentId: student.id, subjectId: subject.id, semester } }); const fields = ['internal', 'assignment', 'lab', 'examMarks']; const values = {}; for (const k of fields) { const v = b[k] === undefined ? (existing?.[k] ?? 0) : Number(b[k]); if (!Number.isFinite(v) || v < 0) throw fail(400, `${k} must be a non-negative number`); values[k] = v; } const maxMarks = b.maxMarks === undefined ? (existing?.maxMarks ?? 100) : Number(b.maxMarks); if (!Number.isFinite(maxMarks) || maxMarks <= 0) throw fail(400, 'maxMarks must be positive'); const total = fields.reduce((n, k) => n + values[k], 0); const grade = gradeFor(total, maxMarks, student.branch.gradingPolicy); if (total > maxMarks) throw fail(400, 'Total marks cannot exceed maximum marks'); const data = { ...values, maxMarks, total, status: 'draft', grade: grade.grade, gradePoints: grade.points, enteredById: userIdOf(req) }; const row = existing ? await prisma.mark.update({ where: { tenantId_id: { tenantId, id: existing.id } }, data }) : await prisma.mark.create({ data: { id: id(), tenantId, studentId: student.id, subjectId: subject.id, semester, ...data } }); res.status(201).json({ success: true, message: 'Marks saved', data: legacy(row) }); });
const getStudentResult = asyncHandler(async (req, res) => {
  const academic = require('../services/academicProgress');
  const student = await academic.studentFor(req, req.params.studentId);
  const result = await academic.progress(student);
  res.json({ success:true, message:'Result fetched', data:result.semesters, summary:{...result,semesters:undefined} });
});
const getDepartmentResults = asyncHandler(async (req, res) => { const tenantId = tenantOf(req); let deptId = String(req.query.department || req.user.departmentId || req.user.department?._id || req.user.department || ''); if (!deptId) throw fail(400, 'department is required'); if (req.user.role === 'hod' && deptId !== String(req.user.departmentId || req.user.department?._id || req.user.department || '')) throw fail(403, 'You can only view your own department'); const branches = await prisma.branch.findMany({ where: { tenantId, departmentId: deptId }, select: { id: true } }); const branchIds = branches.map((b) => b.id); const students = await prisma.student.findMany({ where: { tenantId, branchId: { in: branchIds } }, select: { id: true } }); const marks = await prisma.mark.findMany({ where: { tenantId, studentId: { in: students.map((s) => s.id) } } }); const subjectIds = [...new Set(marks.map((m) => m.subjectId))]; const subjects = await prisma.subject.findMany({ where: { tenantId, id: { in: subjectIds } } }); const sm = new Map(subjects.map((s) => [s.id, s])); const agg = new Map(); for (const m of marks) { const v = agg.get(m.subjectId) || { subject: sm.get(m.subjectId), totalMarks: 0, count: 0 }; v.totalMarks += m.total; v.count++; agg.set(m.subjectId, v); } res.json({ success: true, message: 'Department results fetched', data: [...agg.values()].filter((v) => v.subject).map((v) => ({ subject: legacy(v.subject), averageMarks: v.count ? Number((v.totalMarks / v.count).toFixed(1)) : 0, studentsGraded: v.count })) }); });

const exportAttendanceShortage = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const threshold = Math.min(100, Math.max(1, Number(req.query.threshold) || 75));
  const allTime=req.query.days==='all';
  const days = Math.min(365, Math.max(1, Number(req.query.days) || 90));
  const since = new Date(); since.setUTCHours(0, 0, 0, 0); since.setUTCDate(since.getUTCDate() - days + 1);
  const branchWhere = { tenantId };
  if (req.user.role === 'hod') {
    const departmentId = req.user.departmentId || req.user.department?._id || req.user.department;
    if (!departmentId) throw fail(403, 'Your account has no department assigned');
    branchWhere.departmentId = String(departmentId);
  }
  const branches = await prisma.branch.findMany({ where:programWhere(branchWhere,req,""), select: { id: true } });
  const branchIds = branches.map((branch) => branch.id);
  const [students, sessions, balances] = await Promise.all([
    prisma.student.findMany({ where: { tenantId, branchId: { in: branchIds }, studentStatus: 'active' }, select: { id: true, rollNumber: true, year: true, section: true, parentPhone: true, branch: { select: { code: true, programType:true,termsPerYear:true } }, user: { select: { name: true } } }, orderBy: { rollNumber: 'asc' }, take: 50001 }),
    prisma.attendanceSession.findMany({ where: { tenantId, branchId: { in: branchIds }, ...(allTime?{}:{date:{gte:since}}) }, select: { records: true,date:true,periodNumber:true,subjectId:true,year:true,semester:true,source:true }, take: 100001 }),
    prisma.attendanceOpeningBalance.findMany({where:{tenantId,subject:{branchId:{in:branchIds}}},take:100001}),
  ]);
  if (students.length > 50000 || sessions.length > 100000 || balances.length > 100000) throw fail(400, 'Narrow the attendance report or shorten the date window to fit the export limit.');
  const counts=require('../../attendance/services/attendanceBalance').countAttendance(sessions,balances,{since:allTime?null:since});
  const quote = (value) => { let s = String(value ?? ''); if (/^[\s]*[=+@-]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const byDay=new Map();for(const d of dailySummaries(sessions)){const c=byDay.get(d.studentId)||{present:0,late:0,partial:0,absent:0,excused:0};c[d.status]++;byDay.set(d.studentId,c);}
  const header = ['Roll number', 'Student', 'Program', 'Branch', 'Year', 'Section', 'Parent phone', 'Sessions attended', 'Sessions held', 'Attendance %','Present days','Late days','Partial days','Absent days','Excused days','Included opening held','Included opening attended','Opening held outside/unknown window','Opening attended outside/unknown window'];
  const rows = students.flatMap((student) => {
    const count = counts.get(student.id);
    if (!count?.total) return [];
    const percentage = Math.round((count.present / count.total) * 1000) / 10;
    return percentage < threshold ? [[student.rollNumber, student.user.name, student.branch.programType, student.branch.code, student.year, student.section, student.parentPhone, count.present, count.total, percentage,...['present','late','partial','absent','excused'].map(k=>byDay.get(student.id)?.[k]||0),count.openingHeld,count.openingAttended,count.excludedOpeningHeld,count.excludedOpeningAttended]] : [];
  });
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="attendance-shortage-${allTime?'all':days+'days'}.csv"` });
  res.send(`\uFEFF${header.map(quote).join(',')}\r\n${rows.map((row) => row.map(quote).join(',')).join('\r\n')}`);
});

module.exports = { reviewLateArrival, identifyAttendanceCard, getCurrentClass, getRoster, getAttendanceSession, markAttendance, getStudentAttendance, getDepartmentOverview, exportAttendanceShortage, getTimetable, getMyTimetable, upsertSlot, deleteSlot, getExams, getMyExams, createExam, updateExam, deleteExam, getMarksSheet, upsertMarks, getStudentResult, getDepartmentResults, gradeFor, validDate };
