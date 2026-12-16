const crypto = require("crypto");
const express = require("express");
const asyncHandler = require("express-async-handler");
const prisma = require("../services/db/prisma");
const { newId } = require("../services/db/id");
const { protect, authorize } = require("../middleware/authMiddleware");
const { requireFeature } = require("../middleware/tenantMiddleware");
const { fail, reply, serializable } = require("../services/postgres/operations");
const router = express.Router();
const admin = authorize("admin");
const studentRole = authorize("student");
const campusFeature = requireFeature("campusTools");
const wrap = (fn) => asyncHandler(async (req, res) => fn(req, res, req.user.tenantId));
const amount = (value, label = "amount") => {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > 100000000) throw fail(400, `Enter a valid ${label}`);
  return Math.round(n * 100) / 100;
};
const text = (value, label, max = 160) => {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) throw fail(400, `Enter ${label} (up to ${max} characters)`);
  return value.trim();
};
const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");

// Device ingestion is token authenticated. Devices send only an enrolled card/code identifier;
// biometric templates, face images and raw biometric data are never accepted or stored.
router.post("/devices/ingest", asyncHandler(async (req, res) => {
  const { deviceCode, externalId, identifier, eventType, occurredAt } = req.body || {};
  if (!["bus_boarding", "attendance_checkin"].includes(eventType)) throw fail(400, "Unsupported device event type");
  const code = text(deviceCode, "device code", 80);
  const ext = text(externalId, "event ID", 120);
  const identity = text(identifier, "card or student code", 120);
  const token = String(req.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (token.length < 24) throw fail(401, "Device token is required");
  const device = await prisma.campusDevice.findFirst({ where: { deviceCode: code, active: true } });
  const suppliedHash = Buffer.from(hash(token)); const storedHash = Buffer.from(device?.tokenHash || "");
  if (!device || suppliedHash.length !== storedHash.length || !crypto.timingSafeEqual(storedHash, suppliedHash)) throw fail(401, "Invalid or disabled device credentials");
  const when = occurredAt ? new Date(occurredAt) : new Date();
  if (!Number.isFinite(when.getTime()) || when.getTime() > Date.now() + 5 * 60000 || when.getTime() < Date.now() - 30 * 86400000) throw fail(400, "Event time must be within the last 30 days");
  const student = await prisma.student.findFirst({ where: { tenantId: device.tenantId, rollNumber: identity, studentStatus: "active", ...(eventType === "bus_boarding" ? { usesCollegeBus: true } : {}) }, select: { id: true, branchId: true, year: true, semester: true, section: true } });
  const event = await prisma.campusDeviceEvent.upsert({
    where: { tenantId_deviceId_externalId: { tenantId: device.tenantId, deviceId: device.id, externalId: ext } },
    create: { id: newId(), tenantId: device.tenantId, deviceId: device.id, externalId: ext, identifier: identity, studentId: student?.id || null, outcome: student ? "student_mapped" : "unmapped_identifier", eventType, occurredAt: when },
    update: {},
  });
  let attendanceRecorded = false;
  if (student && eventType === "attendance_checkin") {
    const local = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(when).reduce((o, p) => (o[p.type] = p.value, o), {});
    const localDay = local.weekday.toLowerCase(); const localTime = `${local.hour}:${local.minute}`;
    const slot = await prisma.timetableSlot.findFirst({ where: { tenantId: device.tenantId, branchId: student.branchId, year: student.year, semester: student.semester, section: student.section, day: { equals: localDay, mode: "insensitive" } }, orderBy: { periodNumber: "asc" } });
    const activeSlot = slot && localTime >= slot.startTime && localTime <= slot.endTime ? slot : null;
    if (activeSlot) {
      const ymd = `${local.year}-${local.month}-${local.day}`; const date = new Date(`${ymd}T00:00:00.000Z`);
      const roster = await prisma.student.findMany({ where: { tenantId: device.tenantId, branchId: student.branchId, year: student.year, semester: student.semester, section: student.section, studentStatus: "active" }, select: { id: true } });
      const key = { tenantId: device.tenantId, branchId: student.branchId, year: student.year, semester: student.semester, section: student.section, subjectId: activeSlot.subjectId, date, periodNumber: activeSlot.periodNumber };
      await prisma.$transaction(async (tx) => {
        const session = await tx.attendanceSession.findUnique({ where: { tenantId_branchId_year_semester_section_subjectId_date_periodNumber: key } });
        const records = Array.isArray(session?.records) ? [...session.records] : roster.map(({ id }) => ({ student: id, status: "absent" }));
        const idx = records.findIndex((r) => r.student === student.id);
        if (idx >= 0) records[idx] = { ...records[idx], status: "present" };
        else records.push({ student: student.id, status: "present" });
        if (session) await tx.attendanceSession.update({ where: { tenantId_id: { tenantId: device.tenantId, id: session.id } }, data: { records } });
        else await tx.attendanceSession.create({ data: { id: newId(), ...key, markedById: device.createdById, records } });
      }, { isolationLevel: "Serializable" });
      attendanceRecorded = true;
    }
  }
  await prisma.campusDevice.update({ where: { tenantId_id: { tenantId: device.tenantId, id: device.id } }, data: { lastSeenAt: new Date() } });
  res.status(202).json({ success: true, message: attendanceRecorded ? "RFID event matched and attendance marked for the active timetable period" : student ? "Device event matched by roll number; no active timetable period was found for attendance" : "Device event received; identifier did not match an active eligible student", data: { id: event.id, outcome: event.outcome, studentMatched: Boolean(event.studentId), attendanceRecorded } });
}));

// Student self-service routes are separate from the admin-only management area below.
router.get("/student/canteen/menu", protect, campusFeature, studentRole, wrap(async (_req, res, tenantId) => reply(res, "Canteen menu", await prisma.canteenProduct.findMany({ where: { tenantId, available: true }, orderBy: [{ category: "asc" }, { name: "asc" }] }))));
router.get("/student/canteen/orders", protect, campusFeature, studentRole, wrap(async (req, res, tenantId) => {
  const profile = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id, studentStatus: "active" }, select: { id: true } });
  if (!profile) throw fail(403, "Active student profile required");
  reply(res, "My canteen orders", await prisma.canteenOrder.findMany({ where: { tenantId, studentId: profile.id }, orderBy: { createdAt: "desc" }, take: 50 }));
}));
router.post("/student/canteen/orders", protect, campusFeature, studentRole, wrap(async (req, res, tenantId) => {
  const profile = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id, studentStatus: "active" }, select: { id: true } });
  if (!profile) throw fail(403, "Active student profile required");
  const { items } = req.body || {};
  if (!Array.isArray(items) || !items.length || items.length > 20) throw fail(400, "Choose at least one menu item");
  const quantities = new Map();
  for (const item of items) { const q = Number(item.quantity); if (!Number.isInteger(q) || q < 1 || q > 20) throw fail(400, "Quantity must be between 1 and 20"); quantities.set(String(item.productId), q); }
  const row = await serializable(async (tx) => {
    const products = await tx.canteenProduct.findMany({ where: { tenantId, id: { in: [...quantities.keys()] }, available: true } });
    if (products.length !== quantities.size) throw fail(409, "A selected menu item is no longer available");
    const lines = products.map((p) => ({ productId: p.id, name: p.name, unitPrice: Number(p.price), quantity: quantities.get(p.id), lineTotal: Number(p.price) * quantities.get(p.id) }));
    for (const p of products) if (p.stock != null) {
      const changed = await tx.canteenProduct.updateMany({ where: { tenantId, id: p.id, stock: { gte: quantities.get(p.id) } }, data: { stock: { decrement: quantities.get(p.id) } } });
      if (!changed.count) throw fail(409, `${p.name} is out of stock`);
    }
    return tx.canteenOrder.create({ data: { id: newId(), tenantId, studentId: profile.id, orderNumber: `CAN-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`, items: lines, total: lines.reduce((sum, line) => sum + line.lineTotal, 0), paymentMode: "counter", createdById: req.user.id } });
  });
  reply(res, "Order sent to the canteen counter", row, 201);
}));
router.get("/student/events", protect, campusFeature, studentRole, wrap(async (_req, res, tenantId) => {
  const rows = await prisma.campusEvent.findMany({ where: { tenantId, published: true, endsAt: { gte: new Date() } }, orderBy: { startsAt: "asc" }, include: { _count: { select: { registrations: true } } } });
  reply(res, "Upcoming campus events", rows);
}));
router.post("/student/events/:id/register", protect, campusFeature, studentRole, wrap(async (req, res, tenantId) => {
  const row = await serializable(async (tx) => {
    const event = await tx.campusEvent.findFirst({ where: { tenantId, id: req.params.id, published: true, endsAt: { gte: new Date() } }, include: { _count: { select: { registrations: true } } } });
    if (!event) throw fail(404, "Event is not open for registration");
    if (event.capacity != null && event._count.registrations >= event.capacity) throw fail(409, "This event is full");
    const key = { tenantId, eventId: event.id, userId: req.user.id };
    return tx.campusEventRegistration.upsert({ where: { tenantId_eventId_userId: key }, create: { id: newId(), ...key }, update: {} });
  });
  reply(res, "Event registration saved", row, 201);
}));
router.get("/student/surveys", protect, campusFeature, studentRole, wrap(async (req, res, tenantId) => {
  const rows = await prisma.feedbackSurvey.findMany({ where: { tenantId, active: true, OR: [{ closesAt: null }, { closesAt: { gt: new Date() } }] }, orderBy: { createdAt: "desc" }, include: { responses: { where: { userId: req.user.id }, select: { id: true, rating: true, comment: true } } } });
  reply(res, "Open feedback surveys", rows.map(({ responses, ...survey }) => ({ ...survey, responded: responses.length > 0, response: responses[0] || null })));
}));
router.post("/student/surveys/:id/respond", protect, campusFeature, studentRole, wrap(async (req, res, tenantId) => {
  const rating = req.body?.rating == null || req.body.rating === "" ? null : Number(req.body.rating);
  const comment = req.body?.comment ? text(req.body.comment, "feedback", 1000) : null;
  if (rating != null && (!Number.isInteger(rating) || rating < 1 || rating > 5)) throw fail(400, "Rating must be from 1 to 5");
  if (rating == null && !comment) throw fail(400, "Enter a rating or feedback comment");
  const survey = await prisma.feedbackSurvey.findFirst({ where: { tenantId, id: req.params.id, active: true, OR: [{ closesAt: null }, { closesAt: { gt: new Date() } }] } });
  if (!survey) throw fail(404, "Survey is closed");
  const row = await prisma.feedbackResponse.upsert({ where: { tenantId_surveyId_userId: { tenantId, surveyId: survey.id, userId: req.user.id } }, create: { id: newId(), tenantId, surveyId: survey.id, userId: req.user.id, rating, comment }, update: { rating, comment, createdAt: new Date() } });
  reply(res, "Feedback recorded", row, 201);
}));
router.post("/student/courses/:courseId/quizzes/:quizId/attempts", protect, campusFeature, studentRole, wrap(async (req, res, tenantId) => {
  const student = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id, studentStatus: "active" }, select: { id: true, branchId: true, year: true, semester: true, section: true } });
  if (!student) throw fail(403, "Active student profile required");
  const quiz = await prisma.digitalQuiz.findFirst({ where: { tenantId, id: req.params.quizId, courseId: req.params.courseId, published: true } });
  const course = await prisma.digitalCourse.findFirst({ where: { tenantId, id: req.params.courseId, published: true, branchId: student.branchId, year: student.year, semester: student.semester, section: student.section }, select: { id: true } });
  if (!quiz || !course) throw fail(404, "Published quiz not found for your class");
  const received = req.body?.answers;
  if (!Array.isArray(received) || received.length > quiz.questions.length) throw fail(400, "Provide valid quiz answers");
  const questionMap = new Map(quiz.questions.map((q) => [q.id, q])); const seen = new Set(); const answers = [];
  for (const answer of received) {
    const q = questionMap.get(answer?.questionId);
    if (!q || seen.has(q.id)) throw fail(400, "A question is unknown or repeated");
    const selected = Number(answer.selectedOption);
    if (!Number.isInteger(selected) || selected < 0 || selected >= q.options.length) throw fail(400, "Choose a valid option for each answered question");
    seen.add(q.id); answers.push({ questionId: q.id, selectedOption: selected });
  }
  const maxScore = quiz.questions.reduce((sum, q) => sum + q.marks, 0);
  const score = quiz.questions.reduce((sum, q) => sum + (answers.find((a) => a.questionId === q.id)?.selectedOption === q.correctOption ? q.marks : 0), 0);
  const row = await serializable(async (tx) => {
    const prior = await tx.digitalQuizAttempt.findMany({ where: { tenantId, quizId: quiz.id, studentId: student.id }, orderBy: { attempt: "desc" }, take: 1 });
    const attemptNumber = (prior[0]?.attempt || 0) + 1;
    if (attemptNumber > quiz.maxAttempts) throw fail(409, "No attempts remain for this quiz");
    return tx.digitalQuizAttempt.create({ data: { id: newId(), tenantId, quizId: quiz.id, studentId: student.id, attempt: attemptNumber, answers, score, maxScore } });
  });
  reply(res, "Quiz submitted and auto-graded", row, 201);
}));
router.get("/student/courses", protect, campusFeature, studentRole, wrap(async (req, res, tenantId) => {
  const profile = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id, studentStatus: "active" }, select: { id: true, branchId: true, year: true, semester: true, section: true } });
  if (!profile) throw fail(403, "Active student profile required");
  const { id: studentId, ...classroom } = profile;
  const courses = await prisma.digitalCourse.findMany({ where: { tenantId, published: true, ...classroom }, orderBy: { title: "asc" } });
  const subjects = await prisma.subject.findMany({ where: { tenantId, id: { in: [...new Set(courses.map((c) => c.subjectId))] } }, select: { id: true, subjectName: true, subjectCode: true } });
  const byId = new Map(subjects.map((s) => [s.id, s]));
  const quizzes = await prisma.digitalQuiz.findMany({ where: { tenantId, courseId: { in: courses.map((c) => c.id) }, published: true }, orderBy: { createdAt: "asc" } });
  const attempts = await prisma.digitalQuizAttempt.findMany({ where: { tenantId, studentId, quizId: { in: quizzes.map((q) => q.id) } }, orderBy: { attempt: "desc" } });
  const attemptsByQuiz = new Map(); for (const a of attempts) if (!attemptsByQuiz.has(a.quizId)) attemptsByQuiz.set(a.quizId, a);
  const quizRows = quizzes.map((q) => ({ ...q, questions: q.questions.map(({ correctOption, ...visible }) => visible), myAttempt: attemptsByQuiz.get(q.id) || null }));
  reply(res, "My course resources and quizzes", courses.map((c) => ({ ...c, subject: byId.get(c.subjectId) || null, quizzes: quizRows.filter((q) => q.courseId === c.id) })));
}));

router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Campus tools are unavailable in support mode"));
  next();
}, admin, requireFeature("campusTools"));

// College budgets: draft/approval state plus immutable, tenant-scoped spend entries.
router.get("/budgets", wrap(async (_req, res, tenantId) => {
  const rows = await prisma.campusBudget.findMany({ where: { tenantId }, orderBy: [{ fiscalYear: "desc" }, { createdAt: "desc" }], include: { entries: true } });
  reply(res, "Budgets", rows.map((b) => ({ ...b, spentAmount: b.entries.reduce((sum, entry) => sum + Number(entry.amount), 0) })));
}));
router.post("/budgets", wrap(async (req, res, tenantId) => {
  const { fiscalYear, title, department, approvedAmount } = req.body || {};
  const row = await prisma.campusBudget.create({ data: { id: newId(), tenantId, fiscalYear: text(fiscalYear, "fiscal year", 20), title: text(title, "budget title"), department: department ? text(department, "department", 100) : null, approvedAmount: amount(approvedAmount, "budget amount"), createdById: req.user.id } });
  reply(res, "Budget created as draft", row, 201);
}));
router.patch("/budgets/:id", wrap(async (req, res, tenantId) => {
  const { status } = req.body || {};
  if (!new Set(["draft", "approved", "closed"]).has(status)) throw fail(400, "Status must be draft, approved or closed");
  const row = await prisma.campusBudget.updateMany({ where: { tenantId, id: req.params.id }, data: { status } });
  if (!row.count) throw fail(404, "Budget not found");
  reply(res, "Budget status updated", await prisma.campusBudget.findFirst({ where: { tenantId, id: req.params.id } }));
}));
router.post("/budgets/:id/entries", wrap(async (req, res, tenantId) => {
  const { category, description, amount: value, spentOn } = req.body || {};
  const budget = await prisma.campusBudget.findFirst({ where: { tenantId, id: req.params.id, status: "approved" } });
  if (!budget) throw fail(409, "Only an approved budget can record spending");
  const date = spentOn ? new Date(spentOn) : new Date();
  if (!Number.isFinite(date.getTime())) throw fail(400, "Enter a valid spend date");
  const spend = amount(value, "expense amount");
  const entry = await serializable(async (tx) => {
    const current = await tx.campusBudget.findFirst({ where: { tenantId, id: budget.id }, include: { entries: true } });
    const spent = current.entries.reduce((sum, item) => sum + Number(item.amount), 0);
    if (spent + spend > Number(current.approvedAmount)) throw fail(409, "This expense exceeds the remaining approved budget");
    return tx.campusBudgetEntry.create({ data: { id: newId(), tenantId, budgetId: budget.id, category: text(category, "expense category", 80), description: text(description, "expense description", 240), amount: spend, spentOn: date, enteredById: req.user.id } });
  });
  reply(res, "Expense recorded", entry, 201);
}));

// Canteen menu and counter orders. Online payment integration is intentionally separate.
router.get("/canteen/products", wrap(async (_req, res, tenantId) => reply(res, "Canteen menu", await prisma.canteenProduct.findMany({ where: { tenantId }, orderBy: [{ category: "asc" }, { name: "asc" }] }))));
router.post("/canteen/products", wrap(async (req, res, tenantId) => {
  const { name, category, price, stock } = req.body || {};
  const qty = stock === "" || stock == null ? null : Number(stock);
  if (qty != null && (!Number.isInteger(qty) || qty < 0 || qty > 1000000)) throw fail(400, "Stock must be a non-negative whole number");
  const row = await prisma.canteenProduct.create({ data: { id: newId(), tenantId, name: text(name, "item name"), category: text(category, "category", 80), price: amount(price, "price"), stock: qty } });
  reply(res, "Menu item added", row, 201);
}));
router.patch("/canteen/products/:id", wrap(async (req, res, tenantId) => {
  const data = {};
  if (req.body?.name !== undefined) data.name = text(req.body.name, "item name");
  if (req.body?.category !== undefined) data.category = text(req.body.category, "category", 80);
  if (req.body?.price !== undefined) data.price = amount(req.body.price, "price");
  if (req.body?.available !== undefined) data.available = Boolean(req.body.available);
  if (req.body?.stock !== undefined) { const n = req.body.stock === null || req.body.stock === "" ? null : Number(req.body.stock); if (n !== null && (!Number.isInteger(n) || n < 0)) throw fail(400, "Stock must be a non-negative whole number"); data.stock = n; }
  const result = await prisma.canteenProduct.updateMany({ where: { tenantId, id: req.params.id }, data });
  if (!result.count) throw fail(404, "Menu item not found");
  reply(res, "Menu item updated", await prisma.canteenProduct.findFirst({ where: { tenantId, id: req.params.id } }));
}));
router.get("/canteen/orders", wrap(async (_req, res, tenantId) => reply(res, "Canteen orders", await prisma.canteenOrder.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 100 }))));
router.post("/canteen/orders", wrap(async (req, res, tenantId) => {
  const { items, studentId, paymentMode } = req.body || {};
  if (!Array.isArray(items) || items.length < 1 || items.length > 30) throw fail(400, "Add between 1 and 30 menu items");
  const quantities = new Map();
  for (const item of items) { const q = Number(item.quantity); if (!Number.isInteger(q) || q < 1 || q > 100) throw fail(400, "Each quantity must be between 1 and 100"); quantities.set(String(item.productId), (quantities.get(String(item.productId)) || 0) + q); }
  const order = await serializable(async (tx) => {
    if (studentId && !await tx.student.findFirst({ where: { tenantId, id: studentId, studentStatus: "active" }, select: { id: true } })) throw fail(404, "Active student not found in this college");
    const products = await tx.canteenProduct.findMany({ where: { tenantId, id: { in: [...quantities.keys()] }, available: true } });
    if (products.length !== quantities.size) throw fail(409, "One or more selected items are unavailable");
    const lines = products.map((product) => ({ productId: product.id, name: product.name, unitPrice: Number(product.price), quantity: quantities.get(product.id), lineTotal: Number(product.price) * quantities.get(product.id) }));
    for (const product of products) if (product.stock != null) {
      const changed = await tx.canteenProduct.updateMany({ where: { tenantId, id: product.id, stock: { gte: quantities.get(product.id) } }, data: { stock: { decrement: quantities.get(product.id) } } });
      if (!changed.count) throw fail(409, `${product.name} does not have enough stock`);
    }
    const orderNumber = `CAN-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    return tx.canteenOrder.create({ data: { id: newId(), tenantId, studentId: studentId ? text(studentId, "student ID", 24) : null, orderNumber, items: lines, total: lines.reduce((sum, line) => sum + line.lineTotal, 0), paymentMode: ["cash", "upi", "counter"].includes(paymentMode) ? paymentMode : "counter", createdById: req.user.id } });
  });
  reply(res, "Canteen order placed", order, 201);
}));
router.patch("/canteen/orders/:id", wrap(async (req, res, tenantId) => {
  const status = req.body?.status;
  if (!new Set(["placed", "preparing", "ready", "completed", "cancelled"]).has(status)) throw fail(400, "Choose a valid order status");
  const row = await serializable(async (tx) => {
    const order = await tx.canteenOrder.findFirst({ where: { tenantId, id: req.params.id } });
    if (!order || ["completed", "cancelled"].includes(order.status)) throw fail(404, "Open canteen order not found");
    if (status === "cancelled") {
      for (const item of order.items) {
        await tx.canteenProduct.updateMany({ where: { tenantId, id: item.productId, stock: { not: null } }, data: { stock: { increment: item.quantity } } });
      }
    }
    return tx.canteenOrder.update({ where: { tenantId_id: { tenantId, id: order.id } }, data: { status } });
  });
  reply(res, "Order status updated", row);
}));

// Rule-based report summaries use tenant aggregates only. No student-level data is sent to an AI provider.
router.get("/reports/overview", wrap(async (_req, res, tenantId) => {
  const [activeStudents, feeSummary, publishedMarks, sessions, budgetCount, openOrders] = await Promise.all([
    prisma.student.count({ where: { tenantId, studentStatus: "active" } }),
    prisma.studentFeeAccount.aggregate({ where: { tenantId }, _sum: { totalAmount: true, paidAmount: true }, _count: { _all: true } }),
    prisma.mark.aggregate({ where: { tenantId, status: "published" }, _avg: { total: true }, _count: { _all: true } }),
    prisma.attendanceSession.count({ where: { tenantId, date: { gte: new Date(Date.now() - 30 * 86400000) } } }),
    prisma.campusBudget.count({ where: { tenantId, status: "approved" } }),
    prisma.canteenOrder.count({ where: { tenantId, status: { in: ["placed", "preparing", "ready"] } } }),
  ]);
  const total = Number(feeSummary._sum.totalAmount || 0); const paid = Number(feeSummary._sum.paidAmount || 0);
  const collectionRate = total > 0 ? Math.round(paid / total * 100) : null;
  const averageMarks = publishedMarks._avg.total == null ? null : Math.round(publishedMarks._avg.total * 10) / 10;
  const insights = [
    activeStudents === 0 ? "No active student profiles were found. Add or import current students before relying on college-wide reports." : `${activeStudents} active student profiles are included in this overview.`,
    collectionRate == null ? "No fee account totals are available yet for a collection-rate comparison." : `Fee collection is ${collectionRate}% across ${feeSummary._count._all} fee accounts; outstanding amount is ₹${Math.max(0, total - paid).toFixed(2)}.`,
    sessions === 0 ? "No class attendance sessions were recorded in the last 30 days." : `${sessions} class attendance sessions were recorded in the last 30 days. Review attendance reports for student-level follow-up.`,
    averageMarks == null ? "No published marks are available for an academic performance trend." : `Published marks average ${averageMarks}; compare branch and semester reports before taking action.`,
  ];
  reply(res, "College report overview", { generatedAt: new Date().toISOString(), method: "rule-based summary", activeStudents, feeAccounts: feeSummary._count._all, feeTotal: total, feePaid: paid, collectionRate, publishedMarks: publishedMarks._count._all, averageMarks, attendanceSessionsLast30Days: sessions, approvedBudgets: budgetCount, openCanteenOrders: openOrders, insights });
}));
router.get("/reports/accreditation", wrap(async (_req, res, tenantId) => {
  const now = new Date(); const cutoff = new Date(now.getTime() - 30 * 86400000);
  const [students, faculty, qualifiedFaculty, marks, attendanceSessions, verifiedPlacements, evidence, branches] = await Promise.all([
    prisma.student.count({ where: { tenantId, studentStatus: "active" } }),
    prisma.faculty.count({ where: { tenantId } }),
    prisma.faculty.count({ where: { tenantId, qualification: { not: null } } }),
    prisma.mark.findMany({ where: { tenantId, status: "published" }, select: { total: true, maxMarks: true } }),
    prisma.attendanceSession.count({ where: { tenantId, date: { gte: cutoff } } }),
    prisma.placementOutcome.count({ where: { tenantId, verifiedAt: { not: null }, outcome: { in: ["placed", "higher_studies"] } } }),
    prisma.governanceRecord.findMany({ where: { tenantId, kind: { contains: "accredit", mode: "insensitive" } }, select: { id: true, title: true, state: true, updatedAt: true }, take: 300, orderBy: { updatedAt: "desc" } }),
    prisma.branch.count({ where: { tenantId } }),
  ]);
  const passCount = marks.filter((m) => Number(m.maxMarks) > 0 && Number(m.total) / Number(m.maxMarks) >= 0.4).length;
  const passPercentage = marks.length ? Math.round(passCount / marks.length * 1000) / 10 : null;
  const indicators = [
    { key: "student_strength", label: "Active student strength", value: students, available: students > 0, source: "active student profiles" },
    { key: "faculty_qualifications", label: "Faculty with qualification recorded", value: qualifiedFaculty, total: faculty, available: faculty > 0, source: "faculty profiles; qualification completion" },
    { key: "published_results", label: "Published mark records", value: marks.length, available: marks.length > 0, source: "published marks" },
    { key: "pass_percentage", label: "Pass percentage (40% threshold)", value: passPercentage, available: marks.length > 0, source: "published marks; pass is total/maxMarks >= 40%" },
    { key: "attendance_evidence", label: "Attendance sessions · last 30 days", value: attendanceSessions, available: attendanceSessions > 0, source: "attendance sessions" },
    { key: "verified_outcomes", label: "Verified placement / higher-study outcomes", value: verifiedPlacements, available: verifiedPlacements > 0, source: "verified placement outcome records" },
    { key: "branches", label: "Branches in scope", value: branches, available: branches > 0, source: "college branch records" },
    { key: "evidence_records", label: "Accreditation evidence records", value: evidence.length, available: evidence.length > 0, source: "governance records tagged accreditation", evidence },
  ];
  reply(res, "Accreditation evidence dashboard", { generatedAt: now.toISOString(), indicators, notice: "Operational evidence summary only; verify criteria, reporting period, and evidence with your accreditation coordinator before NAAC/NBA submission." });
}));
router.post("/assistant/query", wrap(async (req, res, tenantId) => {
  const question = String(req.body?.question || "").trim().slice(0, 300);
  if (!question) throw fail(400, "Ask a college operations question");
  const q = question.toLowerCase();
  if (/(absent|absence|absentee)/.test(q)) {
    const local = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const day = new Date(`${local}T00:00:00.000Z`);
    const sessions = await prisma.attendanceSession.findMany({ where: { tenantId, date: day }, select: { records: true } });
    const absentIds = [...new Set(sessions.flatMap((session) => (session.records || []).filter((item) => item.status === "absent").map((item) => item.student)))];
    const students = await prisma.student.findMany({ where: { tenantId, id: { in: absentIds }, studentStatus: "active" }, select: { id: true, rollNumber: true, branch: { select: { code: true } }, user: { select: { name: true } } }, orderBy: { rollNumber: "asc" } });
    return reply(res, "Attendance answer", { question, answer: students.length ? `${students.length} absent attendance record(s) today. ${students.map((s) => `${s.user.name} (${s.rollNumber}, ${s.branch.code})`).join("; ")}` : "No students are marked absent in today's recorded class sessions.", count: students.length, generatedAt: new Date().toISOString(), method: "tenant-scoped attendance query", dataCoverage: "Only class sessions already recorded for today are included." });
  }
  if (/(fee|due|defaulter|balance)/.test(q)) {
    const rows = await prisma.studentFeeAccount.findMany({ where: { tenantId }, include: { student: { include: { user: { select: { name: true } }, branch: { select: { code: true } } } } }, orderBy: { updatedAt: "desc" }, take: 1000 });
    const due = rows.filter((row) => Number(row.totalAmount) > Number(row.paidAmount)).map((row) => ({ name: row.student.user.name, rollNumber: row.student.rollNumber, branch: row.student.branch.code, due: Number(row.totalAmount) - Number(row.paidAmount) }));
    return reply(res, "Fee answer", { question, answer: `${due.length} account(s) have a balance.`, students: due.slice(0, 100), count: due.length, generatedAt: new Date().toISOString(), method: "tenant-scoped fee query", dataCoverage: "First 1,000 fee accounts are scanned; use fee reports for a complete large-college export." });
  }
  reply(res, "Supported questions", { question, answer: "I can answer attendance absence questions for today and student fee balance questions. Example: ‘Who was absent today?’", generatedAt: new Date().toISOString(), method: "rule-based query", supported: ["today absentees", "fee balances"] });
}));
router.post("/reports/ai", wrap(async (_req, res, tenantId) => {
  const key = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!key || !model) throw fail(503, "AI reports need OPENAI_API_KEY and OPENAI_MODEL configured on the backend");
  const [activeStudents, fees, publishedMarks, attendanceSessions] = await Promise.all([
    prisma.student.count({ where: { tenantId, studentStatus: "active" } }),
    prisma.studentFeeAccount.aggregate({ where: { tenantId }, _sum: { totalAmount: true, paidAmount: true }, _count: { _all: true } }),
    prisma.mark.aggregate({ where: { tenantId, status: "published" }, _avg: { total: true }, _count: { _all: true } }),
    prisma.attendanceSession.count({ where: { tenantId, date: { gte: new Date(Date.now() - 30 * 86400000) } } }),
  ]);
  const metrics = { activeStudents, feeAccounts: fees._count._all, feeTotal: Number(fees._sum.totalAmount || 0), feePaid: Number(fees._sum.paidAmount || 0), publishedMarkCount: publishedMarks._count._all, publishedAverage: publishedMarks._avg.total, attendanceSessionsLast30Days: attendanceSessions };
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, store: false, max_output_tokens: 500, input: [
      { role: "system", content: "Write a concise college operations report using only aggregate metrics. Do not identify, rank, or make decisions about any individual student. Clearly call out missing or small data samples. Give 3 cautious, actionable observations. This is decision support, not a substitute for human review." },
      { role: "user", content: JSON.stringify(metrics) },
    ] }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw fail(response.status === 429 ? 503 : 502, `AI report provider failed (${response.status})`);
  const textOutput = payload.output?.flatMap((item) => item.content || []).filter((item) => item.type === "output_text").map((item) => item.text).join("\n") || payload.output_text;
  if (typeof textOutput !== "string" || !textOutput.trim()) throw fail(502, "AI provider returned no report text");
  reply(res, "AI report generated from aggregate metrics", { report: textOutput.trim(), metrics, model, generatedAt: new Date().toISOString(), decisionSupportOnly: true });
}));

// Device tokens are returned once at registration. Only a hash is retained in the database.
router.get("/devices", wrap(async (_req, res, tenantId) => {
  const [devices, recentEvents] = await Promise.all([
    prisma.campusDevice.findMany({ where: { tenantId }, select: { id: true, deviceCode: true, name: true, kind: true, active: true, lastSeenAt: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
    prisma.campusDeviceEvent.findMany({ where: { tenantId }, orderBy: { occurredAt: "desc" }, take: 50 }),
  ]);
  reply(res, "Campus devices", { devices, recentEvents });
}));
router.post("/devices", wrap(async (req, res, tenantId) => {
  const { name, kind } = req.body || {};
  if (!["rfid", "attendance_code", "biometric_gateway"].includes(kind)) throw fail(400, "Choose RFID, attendance-code or privacy-preserving biometric gateway mode");
  const token = crypto.randomBytes(32).toString("base64url");
  const row = await prisma.campusDevice.create({ data: { id: newId(), tenantId, deviceCode: `dev_${crypto.randomBytes(12).toString("hex")}`, name: text(name, "device name", 100), kind, tokenHash: hash(token), createdById: req.user.id } });
  reply(res, "Device registered. Copy its token now; it will not be shown again.", { id: row.id, deviceCode: row.deviceCode, name: row.name, kind: row.kind, token }, 201);
}));
router.patch("/devices/:id", wrap(async (req, res, tenantId) => {
  if (typeof req.body?.active !== "boolean") throw fail(400, "Provide active true or false");
  const result = await prisma.campusDevice.updateMany({ where: { tenantId, id: req.params.id }, data: { active: req.body.active } });
  if (!result.count) throw fail(404, "Device not found");
  reply(res, "Device status updated", {});
}));

// Inventory with purchase approvals. Stock changes only when an approved PO is received.
router.get("/inventory/items", wrap(async (_req, res, tenantId) => reply(res, "Inventory items", await prisma.campusInventoryItem.findMany({ where: { tenantId }, orderBy: [{ category: "asc" }, { name: "asc" }] }))));
router.post("/inventory/items", wrap(async (req, res, tenantId) => {
  const { sku, name, category, unit, quantity, reorderLevel, unitCost } = req.body || {};
  const qty = Number(quantity || 0); const reorder = Number(reorderLevel || 0);
  if (!Number.isInteger(qty) || qty < 0 || !Number.isInteger(reorder) || reorder < 0) throw fail(400, "Quantity and reorder level must be non-negative whole numbers");
  const item = await prisma.campusInventoryItem.create({ data: { id: newId(), tenantId, sku: text(sku, "SKU", 60), name: text(name, "item name"), category: text(category, "category", 80), unit: unit ? text(unit, "unit", 20) : "unit", quantity: qty, reorderLevel: reorder, unitCost: unitCost ? amount(unitCost, "unit cost") : 0 } });
  reply(res, "Inventory item created", item, 201);
}));
router.get("/inventory/orders", wrap(async (_req, res, tenantId) => reply(res, "Purchase orders", await prisma.campusPurchaseOrder.findMany({ where: { tenantId }, orderBy: { orderedAt: "desc" }, take: 100 }))));
router.post("/inventory/orders", wrap(async (req, res, tenantId) => {
  const { supplier, lines } = req.body || {};
  if (!Array.isArray(lines) || !lines.length || lines.length > 50) throw fail(400, "Add at least one purchase line");
  const combined = new Map();
  for (const line of lines) { const sku = text(line.sku, "SKU", 60); const qty = Number(line.quantity); const cost = amount(line.unitCost, "unit cost"); if (!Number.isInteger(qty) || qty < 1 || qty > 1000000) throw fail(400, "Purchase quantity must be a positive whole number"); const existing = combined.get(sku) || { sku, quantity: 0, unitCost: cost }; if (existing.unitCost !== cost) throw fail(400, "Use one unit cost per SKU in an order"); existing.quantity += qty; combined.set(sku, existing); }
  const order = await serializable(async (tx) => {
    const skuLines = [...combined.values()];
    const items = await tx.campusInventoryItem.findMany({ where: { tenantId, sku: { in: skuLines.map((x) => x.sku) } } });
    if (items.length !== skuLines.length) throw fail(404, "Create each inventory SKU before making a purchase order");
    const bySku = new Map(items.map((i) => [i.sku, i]));
    const cooked = skuLines.map((line) => ({ itemId: bySku.get(line.sku).id, sku: line.sku, name: bySku.get(line.sku).name, quantity: line.quantity, unitCost: line.unitCost, lineTotal: line.quantity * line.unitCost }));
    return tx.campusPurchaseOrder.create({ data: { id: newId(), tenantId, orderNumber: `PO-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`, supplier: text(supplier, "supplier", 120), lines: cooked, total: cooked.reduce((sum, line) => sum + line.lineTotal, 0), createdById: req.user.id } });
  });
  reply(res, "Purchase order created as draft", order, 201);
}));
router.patch("/inventory/orders/:id", wrap(async (req, res, tenantId) => {
  const { status } = req.body || {};
  if (!["approved", "cancelled", "received"].includes(status)) throw fail(400, "Choose approved, cancelled or received");
  const order = await serializable(async (tx) => {
    const current = await tx.campusPurchaseOrder.findFirst({ where: { tenantId, id: req.params.id } });
    if (!current) throw fail(404, "Purchase order not found");
    if (current.status === "draft" && status === "approved") return tx.campusPurchaseOrder.update({ where: { tenantId_id: { tenantId, id: current.id } }, data: { status } });
    if (current.status === "draft" && status === "cancelled") return tx.campusPurchaseOrder.update({ where: { tenantId_id: { tenantId, id: current.id } }, data: { status } });
    if (current.status !== "approved" || !["received", "cancelled"].includes(status)) throw fail(409, "Only approved orders can be received or cancelled");
    if (status === "received") for (const line of current.lines) {
      const changed = await tx.campusInventoryItem.updateMany({ where: { tenantId, id: line.itemId }, data: { quantity: { increment: line.quantity }, unitCost: line.unitCost } });
      if (!changed.count) throw fail(409, `Inventory item ${line.sku} no longer exists`);
    }
    return tx.campusPurchaseOrder.update({ where: { tenantId_id: { tenantId, id: current.id } }, data: { status, ...(status === "received" ? { receivedAt: new Date() } : {}) } });
  });
  reply(res, `Purchase order ${status}`, order);
}));

// Cashbook ledger and reconciliation status; this is not a full statutory accounting/GST system.
router.get("/finance/ledger", wrap(async (_req, res, tenantId) => {
  const [rows, totals] = await Promise.all([
    prisma.campusLedgerEntry.findMany({ where: { tenantId }, orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }], take: 250 }),
    prisma.campusLedgerEntry.groupBy({ by: ["direction", "reconciledAt"], where: { tenantId }, _sum: { amount: true }, _count: { _all: true } }),
  ]);
  const income = rows.filter((r) => r.direction === "income").reduce((s, r) => s + Number(r.amount), 0);
  const expense = rows.filter((r) => r.direction === "expense").reduce((s, r) => s + Number(r.amount), 0);
  reply(res, "Ledger", { rows, income, expense, net: income - expense, unreconciled: totals.filter((r) => !r.reconciledAt).reduce((s, r) => s + r._count._all, 0) });
}));
router.post("/finance/ledger", wrap(async (req, res, tenantId) => {
  const { account, direction, category, memo, reference, amount: value, occurredAt } = req.body || {};
  if (!["income", "expense"].includes(direction)) throw fail(400, "Choose income or expense");
  const date = occurredAt ? new Date(occurredAt) : new Date();
  if (!Number.isFinite(date.getTime()) || date.getTime() > Date.now() + 60000) throw fail(400, "Enter a valid date that is not in the future");
  const row = await prisma.campusLedgerEntry.create({ data: { id: newId(), tenantId, entryNumber: `LE-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`, account: text(account, "account", 80), direction, category: text(category, "category", 80), memo: text(memo, "description", 240), reference: reference ? text(reference, "reference", 100) : null, amount: amount(value), occurredAt: date, createdById: req.user.id } });
  reply(res, "Ledger entry recorded", row, 201);
}));
router.patch("/finance/ledger/:id/reconcile", wrap(async (req, res, tenantId) => {
  if (typeof req.body?.matched !== "boolean") throw fail(400, "Provide matched true or false");
  const result = await prisma.campusLedgerEntry.updateMany({ where: { tenantId, id: req.params.id }, data: { reconciledAt: req.body.matched ? new Date() : null } });
  if (!result.count) throw fail(404, "Ledger entry not found");
  reply(res, req.body.matched ? "Entry reconciled" : "Reconciliation cleared", await prisma.campusLedgerEntry.findFirst({ where: { tenantId, id: req.params.id } }));
}));
router.get("/finance/gst/invoices", wrap(async (_req, res, tenantId) => {
  const invoices = await prisma.gstSalesInvoice.findMany({ where: { tenantId }, orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }], take: 500 });
  const issued = invoices.filter((item) => item.status === "issued");
  const summary = issued.reduce((sum, item) => ({ taxable: sum.taxable + Number(item.taxableAmount), cgst: sum.cgst + Number(item.cgstAmount), sgst: sum.sgst + Number(item.sgstAmount), igst: sum.igst + Number(item.igstAmount), total: sum.total + Number(item.totalAmount) }), { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });
  reply(res, "GST sales invoices", { invoices, summary, disclaimer: "Working sales register only; not a GSTR filing or IRP submission." });
}));
router.post("/finance/gst/invoices", wrap(async (req, res, tenantId) => {
  const body = req.body || {};
  const sellerGstin = text(body.sellerGstin, "seller GSTIN", 15).toUpperCase();
  const recipientGstin = body.recipientGstin ? text(body.recipientGstin, "recipient GSTIN", 15).toUpperCase() : null;
  const gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
  if (!gstinPattern.test(sellerGstin) || (recipientGstin && !gstinPattern.test(recipientGstin))) throw fail(400, "Enter a valid 15-character GSTIN");
  const sellerState = text(body.sellerState, "seller state code", 2); const recipientState = text(body.recipientState, "recipient state code", 2);
  if (!/^\d{2}$/.test(sellerState) || !/^\d{2}$/.test(recipientState)) throw fail(400, "State codes must be two digits");
  if (!Array.isArray(body.lines) || !body.lines.length || body.lines.length > 100) throw fail(400, "Add between 1 and 100 invoice lines");
  const lines = body.lines.map((line) => {
    const quantity = Number(line.quantity); const unitPrice = Number(line.unitPrice); const taxRate = Number(line.taxRate);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 100000 || !Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 100000000 || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) throw fail(400, "Invoice line quantity, unit price or tax rate is invalid");
    const taxable = Math.round(quantity * unitPrice * 100) / 100; const tax = Math.round(taxable * taxRate) / 100;
    return { description: text(line.description, "item description", 200), hsnSac: line.hsnSac ? text(line.hsnSac, "HSN/SAC", 20) : null, quantity, unitPrice, taxRate, taxableAmount: taxable, taxAmount: tax };
  });
  const taxableAmount = lines.reduce((sum, line) => sum + line.taxableAmount, 0);
  const totalTax = lines.reduce((sum, line) => sum + line.taxAmount, 0);
  const intraState = sellerState === recipientState;
  const cgstAmount = intraState ? Math.round(totalTax / 2 * 100) / 100 : 0;
  const sgstAmount = intraState ? Math.round((totalTax - cgstAmount) * 100) / 100 : 0;
  const row = await prisma.gstSalesInvoice.create({ data: {
    id: newId(), tenantId, invoiceNumber: `GST-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
    sellerGstin, recipientName: text(body.recipientName, "recipient name", 160), recipientGstin, sellerState, recipientState,
    supplyType: intraState ? "intra_state" : "inter_state", lines,
    taxableAmount, cgstAmount, sgstAmount, igstAmount: intraState ? 0 : totalTax,
    totalAmount: taxableAmount + totalTax, status: "draft", issueDate: new Date(), createdById: req.user.id,
  } });
  reply(res, "GST invoice draft created", row, 201);
}));
router.patch("/finance/gst/invoices/:id", wrap(async (req, res, tenantId) => {
  const { status } = req.body || {};
  if (!["issued", "cancelled"].includes(status)) throw fail(400, "Choose issued or cancelled");
  const result = await prisma.gstSalesInvoice.updateMany({ where: { tenantId, id: req.params.id, status: "draft" }, data: { status } });
  if (!result.count) throw fail(404, "Draft GST invoice not found");
  reply(res, `GST invoice ${status}`, await prisma.gstSalesInvoice.findFirst({ where: { tenantId, id: req.params.id } }));
}));
router.get("/finance/gst/export.csv", wrap(async (_req, res, tenantId) => {
  const invoices = await prisma.gstSalesInvoice.findMany({ where: { tenantId, status: "issued" }, orderBy: { issueDate: "asc" }, take: 10000 });
  const quote = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const columns = ["Invoice", "Date", "Recipient", "Recipient GSTIN", "Supply", "Taxable", "CGST", "SGST", "IGST", "Total"];
  const lines = invoices.map((i) => [i.invoiceNumber, i.issueDate.toISOString().slice(0, 10), i.recipientName, i.recipientGstin, i.supplyType, i.taxableAmount, i.cgstAmount, i.sgstAmount, i.igstAmount, i.totalAmount].map(quote).join(","));
  res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="gst-sales-register.csv"' });
  res.send(`\uFEFF${columns.map(quote).join(",")}\r\n${lines.join("\r\n")}`);
}));

// Event calendar and feedback surveys.
router.get("/events", wrap(async (_req, res, tenantId) => reply(res, "Events", await prisma.campusEvent.findMany({ where: { tenantId }, orderBy: { startsAt: "desc" }, include: { _count: { select: { registrations: true } } } }))));
router.post("/events", wrap(async (req, res, tenantId) => {
  const { title, details, location, startsAt, endsAt, capacity, published } = req.body || {};
  const start = new Date(startsAt); const end = new Date(endsAt); const cap = capacity === "" || capacity == null ? null : Number(capacity);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start || end < new Date()) throw fail(400, "Choose a future event period with end after start");
  if (cap != null && (!Number.isInteger(cap) || cap < 1 || cap > 100000)) throw fail(400, "Capacity must be a positive whole number");
  const row = await prisma.campusEvent.create({ data: { id: newId(), tenantId, title: text(title, "event title", 120), details: details ? text(details, "details", 2000) : null, location: text(location, "location", 120), startsAt: start, endsAt: end, capacity: cap, published: Boolean(published), createdById: req.user.id } });
  reply(res, "Event created", row, 201);
}));
router.patch("/events/:id", wrap(async (req, res, tenantId) => {
  if (typeof req.body?.published !== "boolean") throw fail(400, "Provide published true or false");
  const result = await prisma.campusEvent.updateMany({ where: { tenantId, id: req.params.id }, data: { published: req.body.published } });
  if (!result.count) throw fail(404, "Event not found");
  reply(res, "Event visibility updated", await prisma.campusEvent.findFirst({ where: { tenantId, id: req.params.id }, include: { _count: { select: { registrations: true } } } }));
}));
router.get("/surveys", wrap(async (_req, res, tenantId) => {
  const surveys = await prisma.feedbackSurvey.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, include: { responses: { select: { rating: true, comment: true, createdAt: true } } } });
  reply(res, "Surveys", surveys.map((s) => ({ ...s, responseCount: s.responses.length, averageRating: s.responses.filter((r) => r.rating != null).length ? s.responses.filter((r) => r.rating != null).reduce((sum, r) => sum + r.rating, 0) / s.responses.filter((r) => r.rating != null).length : null })));
}));
router.post("/surveys", wrap(async (req, res, tenantId) => {
  const { title, question, closesAt } = req.body || {};
  const close = closesAt ? new Date(closesAt) : null;
  if (close && (!Number.isFinite(close.getTime()) || close <= new Date())) throw fail(400, "Survey close time must be in the future");
  const row = await prisma.feedbackSurvey.create({ data: { id: newId(), tenantId, title: text(title, "survey title", 120), question: text(question, "survey question", 500), closesAt: close, createdById: req.user.id } });
  reply(res, "Survey published", row, 201);
}));
router.patch("/surveys/:id", wrap(async (req, res, tenantId) => {
  if (typeof req.body?.active !== "boolean") throw fail(400, "Provide active true or false");
  const result = await prisma.feedbackSurvey.updateMany({ where: { tenantId, id: req.params.id }, data: { active: req.body.active } });
  if (!result.count) throw fail(404, "Survey not found");
  reply(res, "Survey status updated", await prisma.feedbackSurvey.findFirst({ where: { tenantId, id: req.params.id } }));
}));

router.get("/courses", wrap(async (_req, res, tenantId) => {
  const courses = await prisma.digitalCourse.findMany({ where: { tenantId }, orderBy: [{ branchId: "asc" }, { year: "asc" }, { title: "asc" }] });
  const quizzes = await prisma.digitalQuiz.findMany({ where: { tenantId, courseId: { in: courses.map((c) => c.id) } }, select: { id: true, courseId: true, title: true, published: true, maxAttempts: true }, orderBy: { createdAt: "asc" } });
  reply(res, "Course library", courses.map((course) => ({ ...course, quizzes: quizzes.filter((quiz) => quiz.courseId === course.id) })));
}));
router.post("/courses", wrap(async (req, res, tenantId) => {
  const { title, summary, subjectId, branchId, year, semester, section, lessons } = req.body || {};
  const y = Number(year); const sem = Number(semester);
  if (!Number.isInteger(y) || y < 1 || y > 8 || !Number.isInteger(sem) || sem < 1 || sem > 16) throw fail(400, "Choose a valid year and semester");
  const branch = await prisma.branch.findFirst({ where: { tenantId, id: String(branchId) }, select: { id: true } });
  const subject = await prisma.subject.findFirst({ where: { tenantId, id: String(subjectId), branchId: String(branchId) }, select: { id: true } });
  if (!branch || !subject) throw fail(404, "Choose a subject and branch from this college");
  if (!Array.isArray(lessons) || lessons.length < 1 || lessons.length > 100) throw fail(400, "Add between 1 and 100 course resources");
  const normalized = lessons.map((lesson) => {
    const url = text(lesson.url, "resource URL", 1000);
    if (!/^https:\/\//i.test(url) && !url.startsWith("/cloud-files/") && !url.startsWith("/uploads/")) throw fail(400, "Resource links must use HTTPS or a portal upload path");
    return { title: text(lesson.title, "resource title", 160), url, kind: ["video", "reading", "file"].includes(lesson.kind) ? lesson.kind : "reading" };
  });
  const row = await prisma.digitalCourse.create({ data: { id: newId(), tenantId, title: text(title, "course title", 160), summary: summary ? text(summary, "summary", 1200) : null, subjectId: subject.id, branchId: branch.id, year: y, semester: sem, section: text(section || "A", "section", 20), lessons: normalized, createdById: req.user.id } });
  reply(res, "Course created as a draft", row, 201);
}));
router.patch("/courses/:id", wrap(async (req, res, tenantId) => {
  if (typeof req.body?.published !== "boolean") throw fail(400, "Provide published true or false");
  const result = await prisma.digitalCourse.updateMany({ where: { tenantId, id: req.params.id }, data: { published: req.body.published } });
  if (!result.count) throw fail(404, "Course not found");
  reply(res, "Course visibility updated", await prisma.digitalCourse.findFirst({ where: { tenantId, id: req.params.id } }));
}));
router.post("/courses/:id/quizzes", wrap(async (req, res, tenantId) => {
  const course = await prisma.digitalCourse.findFirst({ where: { tenantId, id: req.params.id } });
  if (!course) throw fail(404, "Course not found");
  const { title, instructions, questions, maxAttempts = 1 } = req.body || {};
  if (!Array.isArray(questions) || !questions.length || questions.length > 100) throw fail(400, "Add between 1 and 100 quiz questions");
  const normalized = questions.map((q) => {
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 8) throw fail(400, "Each question needs 2 to 8 options");
    const correctOption = Number(q.correctOption); const marks = Number(q.marks || 1);
    if (!Number.isInteger(correctOption) || correctOption < 0 || correctOption >= q.options.length || !Number.isFinite(marks) || marks <= 0 || marks > 100) throw fail(400, "Question answer or marks are invalid");
    return { id: newId(), text: text(q.text, "question", 500), options: q.options.map((o) => text(o, "option", 300)), correctOption, marks };
  });
  const max = Number(maxAttempts);
  if (!Number.isInteger(max) || max < 1 || max > 10) throw fail(400, "Maximum attempts must be between 1 and 10");
  const quiz = await prisma.digitalQuiz.create({ data: { id: newId(), tenantId, courseId: course.id, title: text(title, "quiz title", 160), instructions: instructions ? text(instructions, "instructions", 1000) : null, questions: normalized, maxAttempts, createdById: req.user.id } });
  const { questions: _answers, ...safe } = quiz;
  reply(res, "Quiz created as a draft", safe, 201);
}));
router.patch("/courses/:courseId/quizzes/:quizId", wrap(async (req, res, tenantId) => {
  if (typeof req.body?.published !== "boolean") throw fail(400, "Provide published true or false");
  const result = await prisma.digitalQuiz.updateMany({ where: { tenantId, courseId: req.params.courseId, id: req.params.quizId }, data: { published: req.body.published } });
  if (!result.count) throw fail(404, "Quiz not found");
  reply(res, "Quiz visibility updated", await prisma.digitalQuiz.findFirst({ where: { tenantId, id: req.params.quizId } }));
}));

module.exports = router;
