const {accountFunding,headAllocation,installmentAllocation,paise,rupees}=require("../../finance/services/scholarshipAllocation");
const asyncHandler = require("express-async-handler");
const bcrypt = require("bcryptjs");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { fail, tenantOf, reply, shape } = require("../../operations/services/operations");
const { latestPromotion } = require("../services/studentPromotion");
const { attendanceFor } = require("../../attendance/services/attendanceSummary");
const { audit } = require("../../data/services/audit");
const { available, buildMemo } = require("../../academics/controllers/midResultController");
const { busStatusForStudent } = require("../../campus/controllers/transportController");
const { hostelInfo } = require("../../campus/controllers/hostelController");
const { allocationCount, eligibility } = require("../services/studentEligibility");
const { normalizePhone } = require("../../../utils/phone");
const { randomPassword } = require("../../../utils/passwords");
const { hasFeature } = require("../../../config/plans");
const { tenantUrl } = require("../../../utils/tenantUrl");
const { sendPhoneMessage } = require("../../../services/messaging");

const studentInclude = { _count:allocationCount, user: { select: { name: true, photo: true } }, branch: { select: { name: true, code: true } } };
const basics = (student) => ({
  _id: student.id, name: student.user.name, photo: student.user.photo?.url || null,
  rollNumber: student.rollNumber, branch: student.branch.name, branchCode: student.branch.code,
  year: student.year, semester: student.semester, section: student.section,
});
const links = (req) => ({ tenantId: tenantOf(req), parentId: String(req.user._id) });

async function myChild(req) {
  const link = await prisma.parentChild.findFirst({
    where: { ...links(req), studentId: req.params.id }, include: { student: { include: studentInclude } },
  });
  if (!link) throw fail(403, "This student is not linked to your account");
  return link.student;
}

const myChildren = asyncHandler(async (req, res) => {
  const rows = await prisma.parentChild.findMany({ where: links(req), include: { student: { include: studentInclude } } });
  reply(res, "Children", rows.map(({ student }) => basics(student)));
});

const overview = asyncHandler(async (req, res) => {
  const student = await myChild(req);
  const tenantId = student.tenantId;
  const [attendance, totals, midExams, promotion, scholarshipReceipts] = await Promise.all([
    attendanceFor(tenantId, student.id),
    prisma.studentFeeAccount.findMany({ where: { tenantId, studentId: student.id }, select: { totalAmount:true,paidAmount:true,scholarships:{select:{receivedAmount:true}} } }),
    available(tenantId, student.id),
    latestPromotion(tenantId, student.id, student),
    prisma.scholarshipAward.aggregate({ where: { tenantId, account: { studentId: student.id } }, _sum: { receivedAmount: true, awardedAmount: true } }),
  ]);
  const feeDue = rupees(totals.reduce((sum,a)=>sum+paise(accountFunding(a).balance),0));
  reply(res, "Overview", { student: basics(student), attendance: attendance.overall, feeDue, scholarshipPending: Math.max(0, Number(scholarshipReceipts._sum.awardedAmount || 0) - Number(scholarshipReceipts._sum.receivedAmount || 0)), midExams, promotion, busEnabled: hasFeature(req.tenant, "transport") && eligibility(student).transport, hostelEnabled:hasFeature(req.tenant,"hostel") && eligibility(student).hostel });
});

const childAttendance = asyncHandler(async (req, res) => {
  const student = await myChild(req);
  reply(res, "Attendance", await attendanceFor(student.tenantId, student.id));
});

const childMemo = asyncHandler(async (req, res) => {
  const { examType } = req.query;
  const semester = Number(req.query.semester);
  if (!Number.isInteger(semester) || semester < 1 || semester > 24 || !["Mid 1", "Mid 2"].includes(examType)) throw fail(400, "Choose a semester and exam");
  const student = await myChild(req);
  reply(res, "Memo", await buildMemo(student.tenantId, student.id, semester, examType));
});

const childFees = asyncHandler(async (req, res) => {
  const student = await myChild(req);
  const where = { tenantId: student.tenantId, studentId: student.id };
  const [accounts, payments] = await prisma.$transaction([
    prisma.studentFeeAccount.findMany({ where, include: { heads: true, installments:true, scholarships: true, concessions: { where: { status: { in: ["approved", "pending"] } } } } }),
    prisma.payment.findMany({ where, take: 20, orderBy: { createdAt: "desc" },
      select: { id: true, receiptNumber: true, amount: true, paymentMode: true, createdAt: true } }),
  ]);
  reply(res, "Fees", {
    accounts: accounts.map((row) => ({ ...shape(row), ...accountFunding(row), totalAmount: Number(row.totalAmount), paidAmount: Number(row.paidAmount),
      installments: installmentAllocation(row,row.installments).map(i=>({...shape(i),amount:Number(i.amount),paidAmount:Number(i.paidAmount),fineAccrued:Number(i.fineAccrued)})),
      scholarships: row.scholarships.map((award) => ({ ...shape(award), awardedAmount: Number(award.awardedAmount), receivedAmount: Number(award.receivedAmount), pendingAmount: Math.max(0, Number(award.awardedAmount) - Number(award.receivedAmount)) })),
      concessions: row.concessions.map((item) => ({ ...shape(item), amount: Number(item.amount) })),
      heads: headAllocation(row).map((head) => ({ ...shape(head), amount: Number(head.amount), paid: Number(head.paid) })) })),
    payments: payments.map((row) => ({ ...shape(row), amount: Number(row.amount) })),
    due: rupees(accounts.reduce((sum,row)=>sum+paise(accountFunding(row).balance),0)),
    scholarshipPending: accounts.reduce((sum, row) => sum + row.scholarships.reduce((pending, award) => pending + Math.max(0, Number(award.awardedAmount) - Number(award.receivedAmount)), 0), 0),
  });
});

const childBus = asyncHandler(async (req, res) => {
  const student = await myChild(req);
  if (!hasFeature(req.tenant, "transport")) throw fail(402, "Transport tracking is not included in this college's plan.");
  if (!eligibility(student).transport) throw fail(403,"Transport is available only to students using the college bus.");
  const [status,boarding] = await Promise.all([
    busStatusForStudent(student.tenantId, student.id),
    prisma.campusDeviceEvent.findFirst({where:{tenantId:student.tenantId,studentId:student.id,eventType:"bus_boarding",outcome:"student_mapped"},select:{occurredAt:true},orderBy:{occurredAt:"desc"}})
  ]);
  reply(res,"Bus",status?{...status,lastBoardingAt:boarding?.occurredAt||null}:null);
});
const childHostel = asyncHandler(async (req,res) => {
  const student = await myChild(req);
  if (!hasFeature(req.tenant,"hostel")) throw fail(402,"Hostel is not included in this college's plan.");
  if (!eligibility(student).hostel) throw fail(403,"Hostel is available only to students staying in the hostel.");
  reply(res,"Hostel",await hostelInfo(student.tenantId,student.id));
});

const listParents = asyncHandler(async (req, res) => {
  const where = { tenantId: tenantOf(req), role: "parent" };
  const page = Math.max(1, Math.min(100000, Math.trunc(Number(req.query.page) || 1)));
  const contains = String(req.query.q || "").slice(0, 160).replace(/[\\%_]/g, "\\$&");
  if (contains) where.OR = ["name", "phone"].map((field) => ({ [field]: { contains, mode: "insensitive" } }));
  const [rows, total] = await prisma.$transaction([
    prisma.user.findMany({ where, skip: (page - 1) * 50, take: 50, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, name: true, phone: true, status: true, lastLoginAt: true,
        parentChildren: { include: { student: { select: { rollNumber: true, user: { select: { name: true } } } } } } } }),
    prisma.user.count({ where }),
  ]);
  const items = rows.map(({ parentChildren, ...row }) => ({
    ...shape(row), children: parentChildren.map(({ student }) => ({ rollNumber: student.rollNumber, name: student.user.name })),
  }));
  reply(res, "Parents", { items, total, page });
});

const generateAccounts = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const students = await prisma.student.findMany({
    where: { tenantId, studentStatus: "active", AND: [{ parentPhone: { not: null } }, { parentPhone: { not: "" } }] },
    select: { id: true, rollNumber: true, parentPhone: true, fatherName: true, motherName: true, user: { select: { name: true } } },
  });
  const grouped = new Map();
  for (const student of students) {
    const phone = normalizePhone(student.parentPhone);
    if (!phone) continue;
    if (!grouped.has(phone)) grouped.set(phone, []);
    grouped.get(phone).push(student);
  }
  const accounts = await prisma.user.findMany({
    where: { tenantId, role: "parent", phone: { in: [...grouped.keys()] } }, select: { id: true, phone: true },
  });
  const existing = new Map(accounts.map((row) => [row.phone, row.id]));
  const newGroups = [...grouped].filter(([phone]) => !existing.has(phone));
  const prepared = [];
  for (const [phone, kids] of newGroups.slice(0, 300)) {
    const password = randomPassword(8);
    const [first] = kids;
    const name = (first.fatherName || first.motherName || `Parent of ${first.user.name || first.rollNumber}`).slice(0, 100);
    prepared.push({ phone, kids, password, name, hash: await bcrypt.hash(password, 10), id: newId(), email: `${phone}@parents.local` });
  }
  const { created, linked } = await prisma.$transaction(async (tx) => {
    const newIds = new Set();
    if (prepared.length) {
      const rows = await tx.user.createManyAndReturn({
        data: prepared.map(({ id, name, phone, hash, email }) => ({ id, tenantId, name, phone, email, password: hash, role: "parent" })),
        skipDuplicates: true, select: { id: true },
      });
      for (const row of rows) newIds.add(row.id);
      const persisted = await tx.user.findMany({
        where: { tenantId, role: "parent", email: { in: prepared.map((row) => row.email) } }, select: { id: true, phone: true },
      });
      for (const row of persisted) existing.set(row.phone, row.id);
    }
    const data = [];
    for (const [phone, parentId] of existing) {
      for (const kid of grouped.get(phone) || []) data.push({ tenantId, parentId, studentId: kid.id });
    }
    const inserted = data.length ? await tx.parentChild.createMany({ data, skipDuplicates: true }) : { count: 0 };
    const newLinks = data.filter(({ parentId }) => newIds.has(parentId)).length;
    return {
      created: prepared.filter((row) => newIds.has(row.id)).map(({ name, phone, password, kids }) => ({
        name, phone, password, children: kids.map((kid) => kid.user.name || kid.rollNumber),
      })),
      linked: inserted.count - newLinks,
    };
  });
  let smsSent = 0;
  if (req.body?.sendSms && hasFeature(req.tenant, "parentAlerts")) {
    for (const parent of created) {
      const result = await sendPhoneMessage({ to: parent.phone, event: "parent-login",
        text: `${req.tenant.name}: Parent login ${tenantUrl(req.tenant, "/login")}. User: ${parent.phone}, password: ${parent.password}. Please change it after login.` });
      if (result.status === "sent") smsSent += 1;
    }
  }
  await audit(req, tenantId, { action: `Created ${created.length} parent accounts`, module: "users" });
  reply(res, `Created ${created.length} parent accounts`, {
    created, linked, smsSent, remaining: Math.max(0, newGroups.length - prepared.length),
    withoutValidPhone: students.length - [...grouped.values()].reduce((sum, group) => sum + group.length, 0),
    totalStudentsWithPhone: students.length,
  });
});

const resetParentPassword = asyncHandler(async (req, res) => {
  const password = randomPassword(8);
  try {
    const row = await prisma.user.update({ where: { tenantId: tenantOf(req), id: req.params.id, role: "parent" },
      data: { password: await bcrypt.hash(password, 10), resetTokenHash: null, resetTokenExpires: null }, select: { phone: true } });
    await audit(req, tenantOf(req), { action: "Reset parent password", module: "users" });
    reply(res, "Password reset", { phone: row.phone, password });
  } catch (error) {
    if (error.code === "P2025") throw fail(404, "Parent account not found");
    throw error;
  }
});

const deleteParent = asyncHandler(async (req, res) => {
  const removed = await prisma.user.deleteMany({ where: { tenantId: tenantOf(req), id: req.params.id, role: "parent" } });
  if (!removed.count) throw fail(404, "Parent account not found");
  reply(res, "Parent account removed", {});
});

module.exports = { myChildren, overview, childAttendance, childMemo, childFees, childBus, childHostel, listParents, generateAccounts, resetParentPassword, deleteParent };
