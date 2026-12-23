const crypto = require("crypto");
const express = require("express");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protectPostgres } = require("../../../middleware/postgresAuthMiddleware");
const { authorize } = require("../../../middleware/authMiddleware");
const { staffAccess } = require("../../../middleware/staffAccess");
const { fail } = require("../../operations/services/operations");
const { sendPhoneMessage } = require("../../../services/messaging");

const router = express.Router();
router.use(protectPostgres);
const tenantOf = (req) => String(req.user.tenantId);
const idOf = (value) => /^[a-f0-9]{24}$/i.test(String(value || ""));
const utcDate = (value, label) => {
  const d = new Date(`${String(value || "").slice(0, 10)}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) || !Number.isFinite(d.getTime())) throw fail(400, `Enter a valid ${label}`);
  return d;
};
const parseIndiaDateTime = (value) => {
  const input = String(value || "");
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(input) ? `${input}+05:30` : input;
  return new Date(normalized);
};
const otpHash = (v) => crypto.createHash("sha256").update(String(v)).digest("hex");
const checkParentLink = async (tenantId, parentId, studentId) => {
  const link = await prisma.parentChild.findFirst({ where: { tenantId, parentId, studentId }, select: { studentId: true } });
  if (!link) throw fail(403, "This student is not linked to your parent account");
};

// Student leave -> parent confirmation -> authorized faculty review -> excused attendance.
router.post("/leaves", authorize("student"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const student = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id, studentStatus: "active" }, select: { id: true } });
  if (!student) throw fail(403, "Active student profile required");
  const startDate = utcDate(req.body.startDate, "start date"); const endDate = utcDate(req.body.endDate, "end date");
  if (endDate < startDate || startDate < utcDate(new Date().toISOString().slice(0, 10), "start date")) throw fail(400, "Choose a future date range");
  const reason = String(req.body.reason || "").trim(); if (reason.length < 5 || reason.length > 1000) throw fail(400, "Explain the leave reason (5–1000 characters)");
  const parent = await prisma.parentChild.findFirst({ where: { tenantId, studentId: student.id }, select: { parentId: true } });
  if (!parent) throw fail(409, "A linked parent account is needed to confirm leave requests");
  const row = await prisma.studentLeaveRequest.create({ data: { id: newId(), tenantId, studentId: student.id, parentId: parent.parentId, startDate, endDate, reason } });
  await prisma.notification.create({ data: { id: newId(), tenantId, userId: parent.parentId, type: "leave", title: "Student leave needs confirmation", message: reason, link: "/parent" } });
  res.status(201).json({ success: true, message: "Leave request sent to parent for confirmation", data: row });
}));
router.get("/leaves/mine", authorize("student"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const student = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id }, select: { id: true } });
  const rows = student ? await prisma.studentLeaveRequest.findMany({ where: { tenantId, studentId: student.id }, orderBy: { createdAt: "desc" }, take: 100 }) : [];
  res.json({ success: true, data: rows });
}));
router.get("/leaves/parent/:studentId", authorize("parent"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); await checkParentLink(tenantId, req.user.id, req.params.studentId);
  const rows = await prisma.studentLeaveRequest.findMany({ where: { tenantId, studentId: req.params.studentId, parentId: req.user.id }, orderBy: { createdAt: "desc" }, take: 100 });
  res.json({ success: true, data: rows });
}));
router.post("/leaves/:id/parent-confirm", authorize("parent"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const row = await prisma.studentLeaveRequest.findFirst({ where: { tenantId, id: req.params.id, parentId: req.user.id, status: "parent_pending" } });
  if (!row) throw fail(404, "Pending linked leave request not found");
  await checkParentLink(tenantId, req.user.id, row.studentId);
  const updated = await prisma.studentLeaveRequest.update({ where: { tenantId_id: { tenantId, id: row.id } }, data: { status: "faculty_pending", parentConfirmedAt: new Date() } });
  res.json({ success: true, message: "Parent confirmation recorded; sent for faculty approval", data: updated });
}));
router.get("/leaves/review", authorize("admin", "hod", "faculty"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const where = { tenantId, status: "faculty_pending" };
  if (req.user.role === "faculty") {
    const classes = await prisma.facultyAssignment.findMany({ where: { tenantId, faculty: { userId: req.user.id } }, select: { branchId: true, year: true, semester: true, section: true } });
    where.student = classes.length ? { OR: classes.map((c) => ({ branchId: c.branchId, year: c.year, semester: c.semester, section: c.section })) } : { id: "none" };
  }
  if (req.user.role === "hod") where.student = { branch: { departmentId: req.user.departmentId } };
  const rows = await prisma.studentLeaveRequest.findMany({ where, include: { student: { include: { user: { select: { name: true } }, branch: { select: { code: true, departmentId: true } } } } }, orderBy: [{ startDate: "asc" }, { createdAt: "asc" }], take: 200 });
  res.json({ success: true, data: rows });
}));
router.post("/leaves/:id/review", authorize("admin", "hod", "faculty"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const decision = String(req.body.decision || "");
  if (!["approved", "rejected"].includes(decision)) throw fail(400, "Choose approved or rejected");
  const result = await prisma.$transaction(async (tx) => {
    const row = await tx.studentLeaveRequest.findFirst({ where: { tenantId, id: req.params.id, status: "faculty_pending" }, include: { student: true } });
    if (!row) throw fail(404, "Pending leave request not found");
    if (req.user.role === "faculty" && !await tx.facultyAssignment.findFirst({ where: { tenantId, faculty: { userId: req.user.id }, branchId: row.student.branchId, year: row.student.year, semester: row.student.semester, section: row.student.section }, select: { id: true } })) throw fail(403, "Only the student's assigned faculty can review this leave");
    if (req.user.role === "hod" && !await tx.branch.findFirst({ where: { tenantId, id: row.student.branchId, departmentId: req.user.departmentId }, select: { id: true } })) throw fail(403, "This student is outside your department");
    if (decision === "approved") {
      const slots = await tx.timetableSlot.findMany({ where: { tenantId, branchId: row.student.branchId, year: row.student.year, semester: row.student.semester, section: row.student.section }, select: { subjectId: true, day: true, periodNumber: true,faculty:{select:{userId:true}} } });
      for (let day = new Date(row.startDate); day <= row.endDate; day.setUTCDate(day.getUTCDate() + 1)) {
        const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "Asia/Kolkata" }).format(day);
        for (const slot of slots.filter((item) => item.day.toLowerCase() === weekday.toLowerCase())) {
          const date = new Date(day);
          const key = { tenantId, branchId: row.student.branchId, year: row.student.year, semester: row.student.semester, section: row.student.section, subjectId: slot.subjectId, date, periodNumber: slot.periodNumber };
          if(await require("../../attendance/services/attendanceBalance").overlap(tx,tenantId,key,[row.studentId]))continue;
          const session = await tx.attendanceSession.findUnique({ where: { tenantId_branchId_year_semester_section_subjectId_date_periodNumber: key }, select: { id: true, records: true,source:true } });
          if(session&&session.source!=="live")continue;
          const records = Array.isArray(session?.records) ? [...session.records] : [];
          const index = records.findIndex((r) => r.student === row.studentId);
          const prior=index>=0?records[index].status:null;
          if (index >= 0) records[index] = { ...records[index], status: "excused" };
          else records.push({ student: row.studentId, status: "excused" });
          const saved=session?await tx.attendanceSession.update({ where: { tenantId_id: { tenantId, id: session.id } }, data: { records } }):await tx.attendanceSession.create({ data: { id: newId(), ...key, markedById: slot.faculty.userId, records } });
          const flow=require("../../attendance/services/attendanceDayFlow");
          if(prior!=="excused")await flow.audit(tx,tenantId,req.user.id,"Approved leave reflected in attendance",saved.id,{studentId:row.studentId,from:prior,to:"excused",leaveId:row.id});
          const settings=await tx.collegeSettings.findUnique({where:{tenantId},select:{alerts:true}});
          await flow.reconcile(tx,tenantId,flow.classOf(key),date,settings?.alerts,req.user.id);
        }
      }
    }
    const updated = await tx.studentLeaveRequest.update({ where: { tenantId_id: { tenantId, id: row.id } }, data: { status: decision, reviewedById: req.user.id, reviewedAt: new Date(), reviewNote: String(req.body.reviewNote || "").trim().slice(0, 1000), attendanceReflected: decision === "approved" } });
    await tx.notification.create({ data: { id: newId(), tenantId, userId: row.student.userId, type: "leave", title: `Leave ${decision}`, message: decision === "approved" ? "Your approved leave is reflected as excused attendance." : "Your leave request was not approved.", link: "/student/attendance" } });
    return updated;
  }, { isolationLevel: "Serializable" });
  res.json({ success: true, data: result });
}));

router.get("/outpasses/mine", authorize("student"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const student = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id }, select: { id: true } });
  const rows = student ? await prisma.studentOutpass.findMany({ where: { tenantId, studentId: student.id }, select: { id: true, reason: true, destination: true, startsAt: true, expectedReturn: true, status: true, parentApprovedAt: true, checkedOutAt: true, checkedInAt: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 50 }) : [];
  res.json({ success: true, data: rows });
}));
router.get("/outpasses/parent/:studentId", authorize("parent"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); await checkParentLink(tenantId, req.user.id, req.params.studentId);
  const rows = await prisma.studentOutpass.findMany({ where: { tenantId, studentId: req.params.studentId, parentId: req.user.id }, select: { id: true, reason: true, destination: true, startsAt: true, expectedReturn: true, otpExpiresAt: true, status: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 50 });
  res.json({ success: true, data: rows });
}));

// Parent-teacher meetings can only be booked for a linked child and an active faculty user.
router.get("/ptm/faculty", authorize("parent"), asyncHandler(async (req, res) => {
  const rows = await prisma.faculty.findMany({ where: { tenantId: tenantOf(req), user: { status: "active" } }, select: { user: { select: { id: true, name: true } }, department: { select: { name: true } } }, orderBy: { user: { name: "asc" } }, take: 500 });
  res.json({ success: true, data: rows.map((f) => ({ id: f.user.id, name: f.user.name, department: f.department?.name })) });
}));
router.get("/ptm/mine", authorize("parent", "faculty", "admin"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const where = { tenantId, status: "booked" };
  if (req.user.role === "parent") where.parentId = req.user.id;
  if (req.user.role === "faculty") where.facultyUserId = req.user.id;
  const rows = await prisma.parentTeacherMeeting.findMany({ where, include: { student: { include: { user: { select: { name: true } }, branch: { select: { code: true } } } } }, orderBy: { startsAt: "asc" }, take: 100 });
  res.json({ success: true, data: rows });
}));
router.post("/ptm/book", authorize("parent"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const { studentId, facultyUserId, startsAt, topic } = req.body || {};
  if (!idOf(studentId) || !idOf(facultyUserId)) throw fail(400, "Choose a linked student and faculty member");
  await checkParentLink(tenantId, req.user.id, studentId);
  const start = parseIndiaDateTime(startsAt); if (!Number.isFinite(start.getTime()) || start <= new Date() || start > new Date(Date.now() + 90 * 86400000)) throw fail(400, "Choose a meeting time within the next 90 days");
  const faculty = await prisma.faculty.findFirst({ where: { tenantId, userId: facultyUserId, user: { status: "active" } }, select: { id: true } });
  if (!faculty) throw fail(404, "Active faculty member not found");
  const end = new Date(start.getTime() + 20 * 60000);
  const row = await prisma.$transaction(async (tx) => {
    const overlap = await tx.parentTeacherMeeting.findFirst({ where: { tenantId, facultyUserId, status: "booked", startsAt: { lt: end }, endsAt: { gt: start } }, select: { id: true } });
    if (overlap) throw fail(409, "That faculty time is already booked");
    return tx.parentTeacherMeeting.create({ data: { id: newId(), tenantId, studentId, parentId: req.user.id, facultyUserId, startsAt: start, endsAt: end, topic: String(topic || "").trim().slice(0, 500) || "Student progress" } });
  }, { isolationLevel: "Serializable" });
  await prisma.notification.create({ data: { id: newId(), tenantId, userId: facultyUserId, type: "meeting", title: "Parent-teacher meeting booked", message: `${start.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} · ${row.topic}` } });
  res.status(201).json({ success: true, message: "Meeting booked; reminder will be sent when the college runs the reminder job", data: row });
}));
router.post("/ptm/reminders", authorize("admin"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const now = new Date(); const until = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const rows = await prisma.parentTeacherMeeting.findMany({ where: { tenantId, status: "booked", reminderSentAt: null, startsAt: { gte: now, lte: until } }, include: { student: { include: { user: { select: { name: true } } } } }, orderBy: { startsAt: "asc" }, take: 200 });
  if (req.body?.dryRun) return res.json({ success: true, data: { due: rows.length, meetings: rows.map((r) => ({ id: r.id, student: r.student.user.name, startsAt: r.startsAt })) } });
  const results = await Promise.all(rows.map(async (row) => {
    const child = await prisma.student.findFirst({ where: { tenantId, id: row.studentId }, select: { parentPhone: true } });
    if (!child?.parentPhone) return { id: row.id, status: "no_parent_phone" };
    const delivery = await sendPhoneMessage({ to: child.parentPhone, channel: "sms", event: "parent-teacher-meeting-reminder", text: `Reminder: ${row.student.user.name}'s meeting is scheduled for ${row.startsAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}.` });
    if (delivery.status === "sent") await prisma.parentTeacherMeeting.update({ where: { tenantId_id: { tenantId, id: row.id } }, data: { reminderSentAt: new Date() } });
    return { id: row.id, status: delivery.status };
  }));
  res.json({ success: true, message: "Reminder run completed", data: { due: rows.length, sent: results.filter((r) => r.status === "sent").length, results } });
}));

// Mentor notes are only visible to assigned mentor, college admin/HOD, and the student.
router.post("/mentor/checkins", authorize("faculty", "admin", "hod"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const studentId = String(req.body.studentId || "");
  if (!idOf(studentId)) throw fail(400, "Choose a student");
  const duty = await prisma.academicDuty.findFirst({ where: { tenantId, kind: "mentor", studentId, endedAt: null, ...(req.user.role === "faculty" ? { faculty: { userId: req.user.id } } : {}) }, include: { faculty: { select: { userId: true } } } });
  if (!duty) throw fail(403, "Only the assigned mentor can add a check-in");
  if (req.user.role === "hod" && duty.departmentId !== req.user.departmentId) throw fail(403, "This student is outside your department");
  const riskLevel = String(req.body.riskLevel || "normal"); if (!["normal", "watch", "urgent"].includes(riskLevel)) throw fail(400, "Choose normal, watch, or urgent risk level");
  const notes = String(req.body.notes || "").trim(); if (!notes || notes.length > 3000) throw fail(400, "Meeting notes are required (maximum 3000 characters)");
  const followUpOn = req.body.followUpOn ? utcDate(req.body.followUpOn, "follow-up date") : null;
  const row = await prisma.mentorCheckin.create({ data: { id: newId(), tenantId, studentId, facultyUserId: duty.faculty.userId, notes, riskLevel, followUpOn, meetingAt: req.body.meetingAt ? parseIndiaDateTime(req.body.meetingAt) : new Date(), createdById: req.user.id } });
  res.status(201).json({ success: true, data: row });
}));
router.get("/mentor/checkins", authorize("faculty", "admin", "hod", "student"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const where = { tenantId };
  if (req.user.role === "student") { const student = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id }, select: { id: true } }); where.studentId = student?.id || "none"; }
  if (req.user.role === "faculty") where.facultyUserId = req.user.id;
  if (req.user.role === "hod") where.student = { branch: { departmentId: req.user.departmentId || "none" } };
  const rows = await prisma.mentorCheckin.findMany({ where, select: { id: true, studentId: true, facultyUserId: true, meetingAt: true, notes: true, riskLevel: true, followUpOn: true, createdAt: true, student: { select: { rollNumber: true, user: { select: { name: true } } } } }, orderBy: [{ riskLevel: "desc" }, { createdAt: "desc" }], take: 200 });
  res.json({ success: true, data: rows });
}));

// Parent-confirmed student out-pass uses an expiring OTP plus a linked parent login.
router.post("/outpasses", authorize("student"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const student = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id, studentStatus: "active" }, select: { id: true, parentPhone: true } });
  if (!student) throw fail(403, "Active student profile required");
  const link = await prisma.parentChild.findFirst({ where: { tenantId, studentId: student.id }, select: { parentId: true } });
  if (!link || !student.parentPhone) throw fail(409, "A linked parent account and phone number are required");
  const startsAt = parseIndiaDateTime(req.body.startsAt); const expectedReturn = parseIndiaDateTime(req.body.expectedReturn);
  const reason = String(req.body.reason || "").trim(); const destination = String(req.body.destination || "").trim();
  if (!reason || reason.length > 500 || !destination || destination.length > 200) throw fail(400, "Enter a destination and reason within the allowed length");
  if (!Number.isFinite(startsAt.getTime()) || startsAt <= new Date() || startsAt > new Date(Date.now() + 90 * 86400000) || !Number.isFinite(expectedReturn.getTime()) || expectedReturn <= startsAt) throw fail(400, "Choose a valid future out-pass period within 90 days");
  const otp = String(crypto.randomInt(100000, 1000000)); const row = await prisma.studentOutpass.create({ data: { id: newId(), tenantId, studentId: student.id, parentId: link.parentId, reason, destination, startsAt, expectedReturn, otpHash: otpHash(otp), otpExpiresAt: new Date(Date.now() + 15 * 60000) } });
  const delivery = await sendPhoneMessage({ to: student.parentPhone, text: `Campus Cloud out-pass OTP: ${otp}. Valid for 15 minutes. Request ${row.id.slice(-6)}.`, channel: "sms", event: "student-outpass-otp" });
  if (delivery.status !== "sent") await prisma.studentOutpass.update({ where: { tenantId_id: { tenantId, id: row.id } }, data: { status: "delivery_failed" } });
  res.status(201).json({ success: true, message: delivery.status === "sent" ? "OTP sent to linked parent phone" : "Request created but parent OTP delivery failed; check college SMS provider setup", data: { id: row.id, status: row.status, delivery: delivery.status } });
}));
router.post("/outpasses/:id/parent-confirm", authorize("parent"), require("../../../services/loginDefense").guard("otp", asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const row = await prisma.studentOutpass.findFirst({ where: { tenantId, id: req.params.id, parentId: req.user.id, status: "parent_pending" } });
  if (!row) throw fail(404, "Pending out-pass not found"); await checkParentLink(tenantId, req.user.id, row.studentId);
  if (row.otpExpiresAt < new Date()) throw fail(400, "OTP is expired");
  if (row.otpAttempts >= 5) throw fail(429, "OTP attempts exceeded; submit a new request");
  const suppliedHash = Buffer.from(otpHash(req.body.otp || "")); const expectedHash = Buffer.from(row.otpHash);
  if (suppliedHash.length !== expectedHash.length || !crypto.timingSafeEqual(suppliedHash, expectedHash)) {
    await prisma.studentOutpass.updateMany({ where: { tenantId, id: row.id, status: "parent_pending", otpAttempts: { lt: 5 } }, data: { otpAttempts: { increment: 1 } } });
    throw fail(400, "OTP is invalid");
  }
  const changed = await prisma.studentOutpass.updateMany({ where: { tenantId, id: row.id, parentId: req.user.id, status: "parent_pending", otpAttempts: { lt: 5 }, otpExpiresAt: { gt: new Date() } }, data: { status: "approved", parentApprovedAt: new Date() } });
  if (!changed.count) throw fail(409, "Out-pass request changed; refresh and try again");
  res.json({ success: true, message: "Parent approval recorded" });
})));
router.get("/outpasses/reception", staffAccess("receptionist"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const rows = await prisma.studentOutpass.findMany({ where: { tenantId, status: { in: ["approved", "checked_out"] } }, include: { student: { include: { user: { select: { name: true } } } } }, orderBy: { startsAt: "asc" }, take: 200 });
  res.json({ success: true, data: rows });
}));
router.post("/outpasses/:id/check", staffAccess("receptionist"), asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const action = req.body.action;
  if (!["out", "return"].includes(action)) throw fail(400, "Action must be out or return");
  const status = action === "out" ? "approved" : "checked_out";
  const updated = await prisma.studentOutpass.updateMany({ where: { tenantId, id: req.params.id, status }, data: action === "out" ? { status: "checked_out", checkedOutAt: new Date() } : { status: "returned", checkedInAt: new Date() } });
  if (!updated.count) throw fail(409, "Out-pass is not in the required state");
  res.json({ success: true, message: action === "out" ? "Student exit recorded" : "Student return recorded" });
}));

module.exports = router;
