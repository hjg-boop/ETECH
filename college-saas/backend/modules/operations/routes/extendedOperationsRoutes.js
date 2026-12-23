const { money } = require("../../workforce/services/governanceRules");
const express = require("express");
const asyncHandler = require("express-async-handler");
const PDFDocument = require("pdfkit");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { staffAccess, staffRoles } = require("../../../middleware/staffAccess");
const { singlePlacementPdf } = require("../../../middleware/uploadMiddleware");
const { fail, reply, serializable } = require("../services/operations");
const { day, field, instant, today, page, pageData, record } = require("../services/campusWorkflow");
const { renderToBuffer } = require("../../../utils/pdfHelpers");

const router = express.Router();
const ops = (fn) => asyncHandler(async (req, res) => fn(req, res, req.user.tenantId));
const exams = staffAccess("examination_cell");
const reception = staffAccess("receptionist");
const placement = staffAccess("placement_officer");
const maintenance = staffAccess("maintenance_support");
const hr = staffAccess("hr_manager");
const student = authorize("student");
const staff = authorize(...staffRoles);
router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "This workflow is unavailable in support mode"));
  next();
});

const collision = (e) => {
  if (e.code === "P2002") throw fail(409, "This assignment or identifier already exists");
  throw e;
};
const fullTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

router.get("/visitors/:id/pass", reception, ops(async (req, res, tenantId) => {
  const visit = await prisma.campusVisit.findFirst({ where: { id: req.params.id, tenantId } });
  if (!visit) throw fail(404, "Visit not found");
  if (visit.cancelledAt || visit.checkedOutAt) throw fail(409, "This visitor pass is no longer active");
  const doc = new PDFDocument({ size: "A6", layout: "landscape", margin: 24 });
  doc.fontSize(17).text(req.tenant.name || "College");
  doc.moveDown(0.5).fontSize(14).text("VISITOR PASS");
  doc.moveDown(0.4).fontSize(10).text(visit.name);
  doc.text(`Host: ${visit.host}`).text(`Purpose: ${visit.purpose}`);
  doc.text(`Pass ID: ${visit.id}`).text(visit.checkedInAt ? `Checked in: ${fullTime.format(visit.checkedInAt)}`
    : visit.appointmentAt ? `Appointment: ${fullTime.format(visit.appointmentAt)}` : "Check in at reception");
  res.type("application/pdf").attachment(`visitor-pass-${visit.id}.pdf`).send(await renderToBuffer(doc));
}));

router.get("/attendance/mine", staff, ops(async (req, res, tenantId) => {
  const rows = await prisma.staffAttendance.findMany({ where: { tenantId, userId: req.user.id },
    orderBy: { day: "desc" }, ...page(req) });
  reply(res, "Attendance history", { ...pageData(rows), today: today() });
}));

router.post("/attendance/mine", staff, ops(async (req, res, tenantId) => {
  const { action } = req.body || {};
  if (!["check_in", "check_out"].includes(action)) throw fail(400, "Choose check-in or check-out");
  const now = new Date();
  const key = { tenantId, userId: req.user.id, day: today() };
  await prisma.$transaction(async (tx) => {
    if (action === "check_in") {
      const result = await tx.staffAttendance.createMany({ data: { id: newId(), ...key, checkedInAt: now }, skipDuplicates: true });
      if (!result.count) throw fail(409, "You already checked in today");
    } else {
      const result = await tx.staffAttendance.updateMany({ where: { ...key, checkedOutAt: null }, data: { checkedOutAt: now } });
      if (!result.count) throw fail(409, "There is no open check-in for today");
    }
    await record(tx, req, "StaffAttendance", req.user.id, `Staff attendance: ${action}`);
  });
  reply(res, "Attendance recorded", {});
}));

router.get("/attendance", hr, ops(async (req, res, tenantId) => {
  const date = req.query.day ? day(req.query.day, "attendance date") : today();
  const rows = await prisma.staffAttendance.findMany({ where: { tenantId, day: date },
    orderBy: [{ checkedInAt: "asc" }, { id: "asc" }], ...page(req), include: { user: { select: { name: true } } } });
  reply(res, "Staff attendance", pageData(rows));
}));

router.put("/attendance/correction", hr, ops(async (req, res, tenantId) => {
  const { userId, date, checkedInAt, checkedOutAt, reason } = req.body || {};
  const attendanceDay = day(date, "attendance date");
  const start = instant(checkedInAt, "check-in time");
  const end = instant(checkedOutAt, "check-out time");
  const note = field(reason, "reason for correction", 240);
  const midnight = attendanceDay.getTime() - 330 * 60000;
  if (start.getTime() < midnight || end.getTime() >= midnight + 86400000 || end <= start || end > new Date()) {
    throw fail(400, "Check-in and check-out must be in order, in the past, and on the selected IST date");
  }
  const row = await serializable(async (tx) => {
    const user = typeof userId === "string" && await tx.user.findFirst({ where: { tenantId, id: userId, role: {in:staffRoles} }, select: { id: true } });
    if (!user) throw fail(404, "Employee not found");
    const key = { tenantId, userId, day: attendanceDay };
    const where = { tenantId_userId_day: key };
    const original = await tx.staffAttendance.findUnique({ where });
    const values = { checkedInAt: start, checkedOutAt: end };
    const saved = await tx.staffAttendance.upsert({ where, create: { id: newId(), ...key, ...values }, update: values });
    const prior = original ? `${original.checkedInAt.toISOString()} / ${original.checkedOutAt?.toISOString() || "no checkout"}` : "no record";
    await record(tx, req, "StaffAttendance", saved.id, `Corrected attendance (${prior}): ${note}`);
    return saved;
  });
  reply(res, "Attendance correction saved", row);
}));

const listStaff = (roles) => ops(async (req, res, tenantId) => {
  const search = field(req.query.search, "search", 120, false);
  const rows = await prisma.user.findMany({ where: { tenantId, status: "active", role: { in: roles },
    ...(search && { name: { contains: search, mode: "insensitive" } }) }, orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, role: true }, ...page(req) });
  reply(res, "Staff options", pageData(rows));
});
router.get("/employee-options", hr, ops(async (req,res,tenantId)=>{
  const rows=await prisma.user.findMany({where:{tenantId,status:"active",role:{in:staffRoles}},select:{id:true,name:true,role:true},orderBy:[{name:"asc"},{id:"asc"}]});
  reply(res,"Staff options",rows.map(u=>({_id:u.id,user:{name:u.name,role:u.role}})));
}));
router.get("/asset-staff", maintenance, listStaff(staffRoles));
router.get("/invigilator-options", exams, listStaff(["faculty", "hod", "staff"]));

router.get("/assets", maintenance, ops(async (req, res, tenantId) => {
  const search = field(req.query.search, "asset search", 120, false);
  const rows = await prisma.campusAsset.findMany({ where: { tenantId,
    ...(search && { OR: ["code", "name", "location"].map((key) => ({ [key]: { contains: search, mode: "insensitive" } })) }) },
    orderBy: { code: "asc" }, include: { holder: { select: { name: true } } }, ...page(req) });
  reply(res, "Asset register", pageData(rows));
}));

router.post("/assets", maintenance, ops(async (req, res, tenantId) => {
  const { code, name, location } = req.body || {};
  const row = await prisma.$transaction(async (tx) => {
    const asset = await tx.campusAsset.create({ data: { id: newId(), tenantId,
      code: field(code, "asset code", 40).toUpperCase(), name: field(name, "asset name", 120), location: field(location, "location", 120) } });
    await tx.assetEvent.create({ data: { id: newId(), tenantId, assetId: asset.id,
      action: "registered", actorName: req.user.name, details: asset.location } });
    return asset;
  }).catch(collision);
  reply(res, "Asset registered", row, 201);
}));

router.get("/assets/:id/history", maintenance, ops(async (req, res, tenantId) => {
  const rows = await prisma.assetEvent.findMany({ where: { tenantId, assetId: req.params.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...page(req) });
  reply(res, "Asset history", pageData(rows));
}));

router.patch("/assets/:id", maintenance, ops(async (req, res, tenantId) => {
  const { action, holderId, location, condition, note } = req.body || {};
  if (!["assign", "return", "condition", "retire"].includes(action)) throw fail(400, "Choose a valid asset action");
  const assetId = req.params.id;
  await serializable(async (tx) => {
    const where = { tenantId, id: assetId, retiredAt: null };
    const asset = await tx.campusAsset.findFirst({ where, include: { holder: { select: { name: true } } } });
    if (!asset) throw fail(404, "Active asset not found");
    const reason = field(note, "a note", 500, action === "retire");
    const data = {};
    let details;
    if (action === "assign") {
      if (asset.holderId) throw fail(409, "Return the asset before assigning it again");
      if (["under_repair", "unusable"].includes(asset.condition)) throw fail(409, "The asset is unavailable in its current condition");
      const holder = typeof holderId === "string" && await tx.user.findFirst({
        where: { tenantId, id: holderId, status: "active", role: { in: staffRoles } }, select: { name: true },
      });
      if (!holder) throw fail(404, "Active employee not found");
      data.holderId = holderId;
      details = `Assigned to ${holder.name}`;
    } else if (action === "return") {
      if (!asset.holderId) throw fail(409, "This asset is already in inventory");
      data.holderId = null;
      data.location = field(location, "return location", 120);
      details = `Returned by ${asset.holder.name} to ${data.location}`;
    } else if (action === "condition") {
      if (!["good", "needs_repair", "under_repair", "unusable"].includes(condition)) throw fail(400, "Choose a valid condition");
      data.condition = condition;
      details = `Condition: ${condition.replaceAll("_", " ")}`;
    } else {
      if (asset.holderId) throw fail(409, "Return the asset before retiring it");
      data.retiredAt = new Date();
      details = "Retired from inventory";
    }
    await tx.campusAsset.update({ where: { tenantId_id: { tenantId, id: assetId } }, data });
    await tx.assetEvent.create({ data: { id: newId(), tenantId, assetId, action, actorName: req.user.name,
      details: reason ? `${details} · ${reason}` : details } });
  });
  reply(res, "Asset updated", {});
}));

async function examFor(tx, tenantId, id) {
  const exam = await tx.exam.findFirst({ where: { tenantId, id } });
  if (!exam) throw fail(404, "Exam not found");
  return exam;
}

function overlap(first, second) {
  const start = (value) => {
    if (!/^\d{2}:\d{2}$/.test(value || "")) return null;
    const [h, m] = value.split(":").map(Number);
    return h * 60 + m;
  };
  const a = start(first.time);
  const b = start(second.time);
  return a === null || b === null || (a < b + second.durationMinutes && b < a + first.durationMinutes);
}

router.get("/exam/:id", exams, ops(async (req, res, tenantId) => {
  const exam = await examFor(prisma, tenantId, req.params.id);
  const students = { where: { tenantId, branchId: exam.branchId, year: exam.year, semester: exam.semester, studentStatus: "active" },
    select: { id: true, rollNumber: true, user: { select: { name: true } } }, orderBy: { rollNumber: "asc" } };
  const search = field(req.query.search, "student search", 120, false);
  if (search) students.where.OR = [{ rollNumber: { contains: search, mode: "insensitive" } }, { user: { name: { contains: search, mode: "insensitive" } } }];
  const [eligible, seats, invigilators] = await prisma.$transaction([
    prisma.student.findMany({ ...students, ...page(req) }),
    prisma.examSeat.findMany({ where: { tenantId, examId: exam.id }, orderBy: [{ room: "asc" }, { seat: "asc" }],
      include: { student: { select: { rollNumber: true, user: { select: { name: true } } } } } }),
    prisma.examInvigilator.findMany({ where: { tenantId, examId: exam.id },
      include: { user: { select: { name: true } } }, orderBy: { room: "asc" } }),
  ]);
  reply(res, "Seating and invigilation", { ...pageData(eligible), seats, invigilators });
}));

router.post("/exam/:id/:kind", exams, ops(async (req, res, tenantId) => {
  const kind = req.params.kind;
  const { studentId, userId, room: rawRoom, seat } = req.body || {};
  const room = field(rawRoom, "exam room", 60).toUpperCase();
  if (!["seats", "invigilators"].includes(kind)) throw fail(404, "Unknown exam assignment");
  const examId = req.params.id;
  const saved = await serializable(async (tx) => {
    const exam = await examFor(tx, tenantId, examId);
    const data = { id: newId(), tenantId, examId, room };
    const otherExam = { date: exam.date, id: { not: examId } };
    if (kind === "seats") {
      if (!Number.isInteger(seat) || seat < 1 || seat > 10000) throw fail(400, "Enter a valid seat number");
      if (typeof studentId !== "string" || !await tx.student.findFirst({ where: {
        tenantId, id: studentId, branchId: exam.branchId, year: exam.year, semester: exam.semester, studentStatus: "active",
      }, select: { id: true } })) throw fail(404, "Eligible student not found");
      const others = await tx.examSeat.findMany({ where: { tenantId, exam: otherExam, OR: [{ studentId }, { room, seat }] },
        select: { exam: { select: { time: true, durationMinutes: true } } } });
      if (others.some((other) => overlap(exam, other.exam))) throw fail(409, "The student or seat is already assigned to an overlapping exam");
      return tx.examSeat.create({ data: { ...data, studentId, seat } });
    }
    if (typeof userId !== "string" || !await tx.user.findFirst({ where: {
      tenantId, id: userId, status: "active", role: { in: ["faculty", "hod", "staff"] },
    }, select: { id: true } })) throw fail(404, "Eligible invigilator not found");
    const others = await tx.examInvigilator.findMany({ where: { tenantId, userId, exam: otherExam },
      select: { exam: { select: { time: true, durationMinutes: true } } } });
    if (others.some((other) => overlap(exam, other.exam))) throw fail(409, "The invigilator has an overlapping exam");
    return tx.examInvigilator.create({ data: { ...data, userId } });
  }).catch(collision);
  reply(res, "Exam assignment saved", saved, 201);
}));

router.delete("/exam/:id/:kind/:row", exams, ops(async (req, res, tenantId) => {
  const model = { seats: prisma.examSeat, invigilators: prisma.examInvigilator }[req.params.kind];
  if (!model || typeof model.deleteMany !== "function") throw fail(404, "Unknown exam assignment");
  if (!(await model.deleteMany({ where: { tenantId, examId: req.params.id, id: req.params.row } })).count) throw fail(404, "Assignment not found");
  reply(res, "Exam assignment removed", {});
}));

router.get("/my-exams", authorize("student", "faculty", "hod", "staff"), ops(async (req, res, tenantId) => {
  const exam = { select: { name: true, date: true, time: true } };
  const rows = req.user.role === "student"
    ? await prisma.examSeat.findMany({ where: { tenantId, student: { userId: req.user.id } }, include: { exam },
      orderBy: [{ exam: { date: "desc" } }, { id: "desc" }], ...page(req) })
    : await prisma.examInvigilator.findMany({ where: { tenantId, userId: req.user.id }, include: { exam },
      orderBy: [{ exam: { date: "desc" } }, { id: "desc" }], ...page(req) });
  reply(res, "My exam assignments", pageData(rows));
}));

const upload = singlePlacementPdf("file");

function pdf(req) {
  const file = req.file;
  if (!file || file.mimetype !== "application/pdf" || !file.originalname.toLowerCase().endsWith(".pdf") ||
    file.buffer.subarray(0, 5).toString() !== "%PDF-") throw fail(400, "Upload a PDF document");
  if (file.size > 2 * 1024 * 1024) throw fail(413, "PDF files must be 2 MB or smaller");
  return file.buffer;
}

router.put("/applications/:id/resume", student, upload, ops(async (req, res, tenantId) => {
  const buffer = pdf(req);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.placementApplication.updateMany({ where: {
      tenantId, id: req.params.id, applicantId: req.user.id, state: { in: ["applied", "interview"] },
    }, data: { resume: buffer, resumeUploadedAt: new Date() } });
    if (!count) throw fail(404, "Your active application was not found");
    await record(tx, req, "PlacementApplication", req.params.id, "Uploaded resume");
  });
  reply(res, "Resume saved", {});
}));

router.put("/applications/:id/offer", placement, upload, ops(async (req, res, tenantId) => {
  const buffer = pdf(req);
  const annualPackage = req.body?.annualPackage ? money(req.body.annualPackage, "annual job package") : null;
  if (annualPackage?.isZero()) throw fail(400, "The annual job package must be greater than zero");
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.placementApplication.updateMany({ where: {
      tenantId, id: req.params.id, state: "selected", offerDecision: null,
      ...(annualPackage && { drive: { kind: "job" } }),
    }, data: { offerLetter: buffer, offerUploadedAt: new Date(), annualPackage } });
    if (!count) throw fail(409, "The application is unavailable or its offer has already been decided");
    await record(tx, req, "PlacementApplication", req.params.id, "Uploaded offer letter");
  });
  reply(res, "Offer letter saved", {});
}));

router.patch("/applications/:id/offer", student, ops(async (req, res, tenantId) => {
  const { decision, version } = req.body || {};
  if (!["accepted", "declined"].includes(decision) || typeof version !== "string" || !Number.isFinite(Date.parse(version))) {
    throw fail(400, "Choose a response to the current offer");
  }
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.placementApplication.updateMany({ where: {
      tenantId, id: req.params.id, applicantId: req.user.id, state: "selected",
      offerUploadedAt: new Date(version), offerDecision: null,
    }, data: { offerDecision: decision, offerRespondedAt: new Date() } });
    if (!count) throw fail(409, "Offer is unavailable or has changed");
    await record(tx, req, "PlacementApplication", req.params.id, `Student ${decision} offer`);
  });
  reply(res, "Offer response saved", {});
}));

router.get("/applications/:id/:kind", (req, res, next) => req.user.role === "student" ? next() : placement(req, res, next),
  ops(async (req, res, tenantId) => {
    const column = { resume: "resume", offer: "offerLetter" }[req.params.kind];
    if (column !== "resume" && column !== "offerLetter") throw fail(404, "Document not found");
    const row = await prisma.placementApplication.findFirst({ where: { tenantId, id: req.params.id,
      ...(req.user.role === "student" ? { applicantId: req.user.id } : {}) }, select: { [column]: true } });
    if (!row?.[column]) throw fail(404, "Document not found");
    res.type("application/pdf").attachment(`${req.params.kind}.pdf`).send(Buffer.from(row[column]));
  }));

module.exports = router;
