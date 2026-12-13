'use strict';
const asyncHandler = require('express-async-handler');
const prisma = require('../../services/db/prisma');
const { buildReceiptPdf } = require('../../utils/receiptPdf');
const { money, validateCategory, validatePaymentMode, id, receiptNumber, number, summarizeAccount } = require('../../services/fees/feeRules');
const { serializable } = require('../../services/postgres/operations');

const tenantIdOf = req => String(req.tenant?._id || req.tenant?.id || '');
const fail = (res, status, message) => { res.status(status); throw new Error(message); };
const { currentAcademicYear } = require("../../services/postgres/academicYear");
const { selectApplicableHeads } = require("../../utils/studentCohort");
const yearOf = async (req) => String(req.query.academicYear || req.body?.academicYear || await currentAcademicYear(tenantIdOf(req))).trim();
const accountInclude = { heads: { orderBy: { createdAt: 'asc' } } };
const refreshTotals = async (tx, tenantId, accountId) => {
  const rows = await tx.feeAccountHead.findMany({ where: { tenantId, accountId }, select: { amount: true, paid: true } });
  const totalAmount = rows.reduce((n, h) => n + Number(h.amount), 0);
  const paidAmount = rows.reduce((n, h) => n + Number(h.paid), 0);
  return tx.studentFeeAccount.update({ where: { tenantId_id: { tenantId, id: accountId } }, data: { totalAmount: money(totalAmount), paidAmount: money(paidAmount) }, include: accountInclude });
};

async function ensureFeeAccount(tenantId, studentId, academicYear, addedById) {
  const student = await prisma.student.findFirst({ where: { tenantId, id: studentId }, select: { id: true, admissionYear: true, rollNumber: true, year: true, branchId: true, residence: true, usesCollegeBus: true } });
  if (!student) { const e = new Error('Student not found'); e.statusCode = 404; throw e; }
  const studentIsHosteller = student.residence === 'hosteller';
  const studentUsesTransport = student.usesCollegeBus === true;
  return serializable(async tx => {
    let account = await tx.studentFeeAccount.findUnique({ where: { tenantId_studentId_academicYear: { tenantId, studentId, academicYear } } });
    if (!account) {
      account = await tx.studentFeeAccount.create({ data: { id: id(), tenantId, studentId, academicYear, hostelOpted: studentIsHosteller, transportOpted: studentUsesTransport } });
    } else {
      // Student service flags are authoritative for existing fee accounts too.
      // Accounts may have been created before hostel/bus data was entered.
      const serviceUpdates = {};
      if (studentIsHosteller && !account.hostelOpted) serviceUpdates.hostelOpted = true;
      if (studentUsesTransport && !account.transportOpted) serviceUpdates.transportOpted = true;
      if (Object.keys(serviceUpdates).length) {
        account = await tx.studentFeeAccount.update({
          where: { tenantId_id: { tenantId, id: account.id } },
          data: serviceUpdates,
        });
      }
    }
    account = await tx.studentFeeAccount.findUnique({ where: { tenantId_id: { tenantId, id: account.id } }, include: accountInclude });
    const categories = ['college', 'other', ...(account.hostelOpted ? ['hostel'] : []), ...(account.transportOpted ? ['transport'] : [])];
    const templates = await tx.feeHead.findMany({ where: { tenantId, category: { in: categories } }, orderBy: [{ name: 'asc' }] });
    for (const category of categories) {
      const wanted = selectApplicableHeads(templates, student, academicYear, category);
      const wantedIds = new Set(wanted.map((head) => head.id));
      const existingTemplateItems = account.heads.filter((head) => head.category === category && head.feeHeadId);
      for (const old of existingTemplateItems) {
        if (!wantedIds.has(old.feeHeadId) && Number(old.paid) === 0) {
          await tx.feeAccountHead.delete({ where: { tenantId_id: { tenantId, id: old.id } } });
        }
      }
      const existingIds = new Set(existingTemplateItems.map((head) => head.feeHeadId));
      for (const head of wanted) {
        if (!existingIds.has(head.id)) await tx.feeAccountHead.create({ data: { id: id(), tenantId, accountId: account.id, category: head.category, label: head.name, amount: head.defaultAmount, feeHeadId: head.id, addedById: addedById || null } });
      }
    }
    return refreshTotals(tx, tenantId, account.id);
  });
}

async function setStudentService(tenantId, accountId, category, enabled, addedById) {
  const { serializable } = require("../../services/postgres/operations");
  return serializable(async (tx) => {
    const account = await tx.studentFeeAccount.findUnique({ where: { tenantId, id: accountId }, include: { ...accountInclude, student: { select: { id: true, admissionYear: true, rollNumber: true, year: true, branchId: true } } } });
    if (!account) throw new Error("Fee account not found");
    const head = account.heads.find((item) => item.category === category);
    if (enabled && !head) {
      const templates = await tx.feeHead.findMany({ where: { tenantId, category }, orderBy: { createdAt: "asc" } });
      const rate = selectApplicableHeads(templates, account.student, account.academicYear, category)[0];
      if (!rate) throw new Error(`No ${category} fee has been configured for ${account.academicYear}`);
      await tx.feeAccountHead.create({ data: { id: id(), tenantId, accountId, category, label: rate.name,
        amount: rate.defaultAmount, feeHeadId: rate.id, addedById } });
    } else if (!enabled && head) {
      if (Number(head.paid) > 0) throw new Error("Payments have already been made for this fee");
      await tx.feeAccountHead.delete({ where: { tenantId, id: head.id } });
    }
    const field = category === "hostel" ? "hostelOpted" : "transportOpted";
    await tx.studentFeeAccount.update({ where: { tenantId, id: accountId }, data: { [field]: enabled } });
    return refreshTotals(tx, tenantId, accountId);
  });
}

// Fee-head template endpoints ------------------------------------------------
const getFeeHeads = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const where = { tenantId };
  if (req.query.academicYear) where.academicYear = String(req.query.academicYear);
  const heads = await prisma.feeHead.findMany({ where, include: { branch: { select: { id: true, code: true, name: true } } }, orderBy: [{ academicYear: 'desc' }, { name: 'asc' }] });
  res.json({ success: true, message: 'Fee heads fetched', data: heads.map(h => ({ ...h, defaultAmount: number(h.defaultAmount), _id: h.id })) });
});
const getPublicFeeStructure = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const academicYear = await yearOf(req);
  const heads = await prisma.feeHead.findMany({ where: { tenantId, academicYear }, select: { id: true, name: true, category: true, defaultAmount: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }] });
  res.json({ success: true, message: 'Fee structure fetched', data: { academicYear, heads: heads.map(h => ({ ...h, _id: h.id, defaultAmount: number(h.defaultAmount) })) } });
});
const createFeeHead = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const { name, academicYear, category = 'other' } = req.body || {};
  const cohortAdmissionYear = req.body?.cohortAdmissionYear === '' || req.body?.cohortAdmissionYear == null ? null : Number(req.body.cohortAdmissionYear);
  const cohortDurationYears = cohortAdmissionYear == null ? null : Number(req.body.cohortDurationYears);
  const branchId = req.body?.branchId ? String(req.body.branchId) : null;
  if (!String(name || '').trim() || !String(academicYear || '').trim() || req.body.defaultAmount === undefined) fail(res, 400, 'name, academicYear and defaultAmount are required');
  if (cohortAdmissionYear != null && (!Number.isInteger(cohortAdmissionYear) || cohortAdmissionYear < 2000 || cohortAdmissionYear > 2100 || !Number.isInteger(cohortDurationYears) || cohortDurationYears < 1 || cohortDurationYears > 10)) fail(res, 400, 'Choose a valid cohort start year and a program duration from 1 to 10 years');
  if (branchId && !await prisma.branch.findFirst({ where: { tenantId, id: branchId }, select: { id: true } })) fail(res, 400, 'Choose a valid branch');
  try { validateCategory(category); const head = await prisma.feeHead.create({ data: { id: id(), tenantId, branchId, name: String(name).trim(), academicYear: String(academicYear).trim(), cohortAdmissionYear, cohortDurationYears, category, defaultAmount: money(req.body.defaultAmount), createdById: req.user.id } });
    res.status(201).json({ success: true, message: 'Fee head created', data: { ...head, _id: head.id, defaultAmount: number(head.defaultAmount) } });
  } catch (e) { if (e.code === 'P2002') fail(res, 409, 'A fee head with this name already exists for the academic year'); throw e; }
});
const updateFeeHead = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const amount = money(req.body.defaultAmount);
  const head = await prisma.$transaction(async (tx) => {
    const result = await tx.feeHead.updateMany({ where: { tenantId, id: String(req.params.id) }, data: { defaultAmount: amount } });
    if (!result.count) fail(res, 404, 'Fee head not found');
    const updated = await tx.feeHead.findFirst({ where: { tenantId, id: String(req.params.id) } });
    const items = await tx.feeAccountHead.findMany({ where: { tenantId, feeHeadId: updated.id, paid: 0 }, select: { id: true, accountId: true } });
    const accounts = new Set();
    for (const item of items) {
      accounts.add(item.accountId);
      await tx.feeAccountHead.update({ where: { tenantId_id: { tenantId, id: item.id } }, data: { amount } });
    }
    for (const accountId of accounts) await refreshTotals(tx, tenantId, accountId);
    return updated;
  });
  res.json({ success: true, message: 'Fee head updated', data: { ...head, _id: head.id, defaultAmount: number(head.defaultAmount) } });
});
const deleteFeeHead = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const used = await prisma.feeAccountHead.count({ where: { tenantId, feeHeadId: String(req.params.id) } });
  if (used) fail(res, 409, 'This fee head is already assigned to student accounts and cannot be deleted');
  const result = await prisma.feeHead.deleteMany({ where: { tenantId, id: String(req.params.id) } });
  if (!result.count) fail(res, 404, 'Fee head not found');
  res.json({ success: true, message: 'Fee head deleted', data: {} });
});

// Student fee accounts ------------------------------------------------------
const listStudentFees = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const academicYear = await yearOf(req);
  const page = Math.max(1, Number(req.query.page) || 1); const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const search = String(req.query.search || '').trim(); const where = { tenantId, ...(search ? { OR: [ { rollNumber: { contains: search, mode: 'insensitive' } }, { user: { name: { contains: search, mode: 'insensitive' } } }, { user: { email: { contains: search, mode: 'insensitive' } } } ] } : {}) };
  const [students, total] = await prisma.$transaction([prisma.student.findMany({ where, include: { user: { select: { name: true, email: true, phone: true } }, branch: { select: { name: true, code: true } } }, orderBy: { rollNumber: 'asc' }, skip: (page - 1) * limit, take: limit }), prisma.student.count({ where })]);
  for (const student of students) {
    await ensureFeeAccount(tenantId, student.id, academicYear, req.user.id);
  }
  const hydrated = await prisma.student.findMany({ where: { tenantId, id: { in: students.map((student) => student.id) } }, include: { user: { select: { name: true, email: true, phone: true } }, branch: { select: { name: true, code: true } }, feeAccounts: { where: { academicYear }, include: accountInclude } }, orderBy: { rollNumber: 'asc' } });
  const rows = hydrated.map(s => { const account = s.feeAccounts[0] || null; delete s.feeAccounts; return { student: { ...s, _id: s.id }, account: account ? summarizeAccount({ ...account, _id: account.id }) : null }; });
  res.json({ success: true, message: 'Student fees fetched', data: { rows, total, page, pages: Math.ceil(total / limit), academicYear } });
});
const getStudentAccount = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const studentId = String(req.params.studentId); const academicYear = await yearOf(req);
  const student = await prisma.student.findFirst({ where: { tenantId, id: studentId }, include: { user: { select: { name: true, email: true, phone: true } }, branch: { select: { code: true, name: true } } } });
  if (!student) fail(res, 404, 'Student not found');
  const account = await ensureFeeAccount(tenantId, studentId, academicYear, req.user.id);
  res.json({ success: true, message: 'Fee account fetched', data: { student: { ...student, _id: student.id }, account: summarizeAccount({ ...account, _id: account.id }) } });
});
const getMyFeeAccounts = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const student = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id } });
  if (!student) return res.json({ success: true, message: 'Fee accounts fetched', data: [] });
  await ensureFeeAccount(tenantId, student.id, await yearOf(req), req.user.id);
  const accounts = await prisma.studentFeeAccount.findMany({ where: { tenantId, studentId: student.id }, include: accountInclude, orderBy: { academicYear: 'desc' } });
  res.json({ success: true, message: 'Fee accounts fetched', data: accounts.map(a => summarizeAccount({ ...a, _id: a.id })) });
});
const updateServices = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const accountId = String(req.params.id); const { hostel, transport, hostelAmount, transportAmount } = req.body || {};
  if (hostel === undefined && transport === undefined) fail(res, 400, 'Nothing to update');
  if ([hostel, transport].some((value) => value !== undefined && typeof value !== "boolean")) {
    fail(res, 400, "Hostel and transport must be true or false");
  }
  const activeYear = await currentAcademicYear(tenantId);
  const account = await prisma.studentFeeAccount.findFirst({ where: { tenantId, id: accountId }, include: { ...accountInclude, student: { select: { id: true, admissionYear: true, rollNumber: true, year: true, branchId: true } } } });
  if (!account) fail(res, 404, 'Fee account not found');
  const updated = await prisma.$transaction(async tx => {
    for (const [category, enabled, amount] of [['hostel', hostel, hostelAmount], ['transport', transport, transportAmount]]) {
      if (enabled === undefined) continue;
      const existing = account.heads.find(h => h.category === category);
      if (enabled) {
        if (!existing) {
          const templates = await tx.feeHead.findMany({ where: { tenantId, category } });
          const template = selectApplicableHeads(templates, account.student, account.academicYear, category)[0];
          const rate = amount === undefined || amount === null || amount === '' ? (template ? number(template.defaultAmount) : null) : money(amount);
          if (rate === null) fail(res, 400, `No ${category} fee has been configured for ${account.academicYear}`);
          await tx.feeAccountHead.create({ data: { id: id(), tenantId, accountId, category, label: template?.name || (category === 'hostel' ? 'Hostel Fee' : 'Transport Fee'), amount: rate, feeHeadId: template?.id || null, addedById: req.user.id } });
        } else if (amount !== undefined && amount !== null && amount !== '') {
          const rate = money(amount); if (rate < number(existing.paid)) fail(res, 400, 'Amount cannot be lower than what has already been paid');
          await tx.feeAccountHead.update({ where: { tenantId_id: { tenantId, id: existing.id } }, data: { amount: rate } });
        }
      } else if (existing) {
        if (number(existing.paid) > 0) fail(res, 409, `Cannot remove the ${category} fee because payments have already been made`);
        await tx.feeAccountHead.delete({ where: { tenantId_id: { tenantId, id: existing.id } } });
      }
    }
    await tx.studentFeeAccount.update({ where: { tenantId_id: { tenantId, id: accountId } }, data: { ...(hostel !== undefined ? { hostelOpted: Boolean(hostel) } : {}), ...(transport !== undefined ? { transportOpted: Boolean(transport) } : {}) } });
    if (account.academicYear === activeYear) {
      await tx.student.update({ where: { tenantId, id: account.studentId }, data: {
        ...(hostel !== undefined ? { residence: hostel ? "hosteller" : "day_scholar" } : {}),
        ...(transport !== undefined ? { usesCollegeBus: transport } : {}),
      } });
    }
    return refreshTotals(tx, tenantId, accountId);
  }, { isolationLevel: 'Serializable' });
  res.json({ success: true, message: 'Fee services updated', data: summarizeAccount({ ...updated, _id: updated.id }) });
});
const addOtherFeeToAccount = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const accountId = String(req.params.id); const label = String(req.body.label || '').trim();
  if (!label) fail(res, 400, 'A label is required for the fee'); const amount = money(req.body.amount, { allowZero: false });
  const account = await prisma.studentFeeAccount.findFirst({ where: { tenantId, id: accountId } }); if (!account) fail(res, 404, 'Fee account not found');
  const updated = await prisma.$transaction(async tx => {
    await tx.feeAccountHead.create({ data: { id: id(), tenantId, accountId, category: 'other', label, amount, addedById: req.user.id } });
    return refreshTotals(tx, tenantId, accountId);
  }, { isolationLevel: 'Serializable' });
  res.status(201).json({ success: true, message: 'Fee added', data: summarizeAccount({ ...updated, _id: updated.id }) });
});
const updateHeadAmount = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const headId = String(req.params.headId); const amount = money(req.body.amount);
  const head = await prisma.feeAccountHead.findFirst({ where: { tenantId, id: headId } }); if (!head) fail(res, 404, 'Fee item not found');
  if (amount < number(head.paid)) fail(res, 400, `Amount cannot be lower than the Rs. ${number(head.paid)} already paid`);
  const account = await prisma.$transaction(async tx => {
    await tx.feeAccountHead.update({ where: { tenantId_id: { tenantId, id: headId } }, data: { amount } });
    return refreshTotals(tx, tenantId, head.accountId);
  }, { isolationLevel: 'Serializable' });
  res.json({ success: true, message: 'Fee updated', data: summarizeAccount({ ...account, _id: account.id }) });
});
const removeOtherFee = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const headId = String(req.params.headId);
  const head = await prisma.feeAccountHead.findFirst({ where: { tenantId, id: headId } }); if (!head) fail(res, 404, 'Fee item not found');
  if (head.category !== 'other') fail(res, 400, 'Only miscellaneous fees can be removed here');
  if (number(head.paid) > 0) fail(res, 409, 'Payments have already been made toward this fee');
  const account = await prisma.$transaction(async tx => {
    await tx.feeAccountHead.delete({ where: { tenantId_id: { tenantId, id: headId } } });
    return refreshTotals(tx, tenantId, head.accountId);
  }, { isolationLevel: 'Serializable' });
  res.json({ success: true, message: 'Fee removed', data: summarizeAccount({ ...account, _id: account.id }) });
});

// Manual payments are immutable ledger entries. The charge balance update and
// receipt creation commit in one serializable transaction to avoid double collection.
const collectPayment = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const studentId = String(req.body.student || ''); const headId = String(req.body.headId || '');
  const amount = money(req.body.amount, { allowZero: false }); const paymentMode = req.body.paymentMode || 'Cash';
  try { validatePaymentMode(paymentMode); } catch (e) { fail(res, 400, e.message); }
  if (!studentId || !headId) fail(res, 400, 'student, headId and a positive amount are required');
  const academicYear = await yearOf(req);
  const account = await ensureFeeAccount(tenantId, studentId, academicYear, req.user.id);
  const result = await prisma.$transaction(async tx => {
    const head = await tx.feeAccountHead.findFirst({ where: { tenantId, accountId: account.id, id: headId } });
    if (!head) fail(res, 404, 'That fee item is not on this student\'s account');
    const outstanding = number(head.amount) - number(head.paid);
    if (amount > outstanding) fail(res, 400, `Payment exceeds the outstanding balance of Rs. ${outstanding.toFixed(2)}`);
    const changed = await tx.feeAccountHead.updateMany({ where: { tenantId, id: head.id, paid: { lte: money(number(head.amount) - amount) } }, data: { paid: { increment: amount } } });
    if (!changed.count) fail(res, 409, 'This fee balance changed while the payment was being recorded. Refresh and try again.');
    const balanceAfter = money(outstanding - amount);
    const payment = await tx.payment.create({ data: { id: id(), tenantId, studentId, accountId: account.id, headId: head.id, category: head.category, feeHeadLabel: head.label, feeAmount: head.amount, balanceAfter, amount, paymentMode, transactionId: req.body.transactionId ? String(req.body.transactionId).trim() : null, receiptNumber: receiptNumber(), academicYear, collectedById: req.user.id }, include: { student: { include: { user: { select: { name: true } }, branch: { select: { name: true, code: true } } } }, collectedBy: { select: { name: true } } } });
    const updatedAccount = await refreshTotals(tx, tenantId, account.id);
    return { payment, account: updatedAccount };
  }, { isolationLevel: 'Serializable' });
  res.status(201).json({ success: true, message: 'Payment recorded', data: { payment: { ...result.payment, _id: result.payment.id, amount: number(result.payment.amount), feeAmount: number(result.payment.feeAmount), balanceAfter: number(result.payment.balanceAfter) }, account: summarizeAccount({ ...result.account, _id: result.account.id }) } });
});
const getPaymentHistory = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); let studentId = String(req.params.studentId || '');
  if (req.user.role === 'student') { const me = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id } }); if (!me) return res.json({ success: true, message: 'Payments fetched', data: [] }); studentId = me.id; }
  if (!studentId) fail(res, 400, 'studentId is required');
  const payments = await prisma.payment.findMany({ where: { tenantId, studentId }, include: { collectedBy: { select: { name: true } }, student: { include: { user: { select: { name: true } }, branch: { select: { code: true } } } } }, orderBy: { createdAt: 'desc' } });
  res.json({ success: true, message: 'Payments fetched', data: payments.map(p => ({ ...p, _id: p.id, amount: number(p.amount), feeAmount: number(p.feeAmount), balanceAfter: number(p.balanceAfter) })) });
});
const getAllPayments = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const page = Math.max(1, Number(req.query.page) || 1); const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const where = { tenantId }; if (req.query.academicYear) where.academicYear = String(req.query.academicYear); if (req.query.category) where.category = String(req.query.category);
  const search = String(req.query.search || '').trim(); if (search) where.OR = [{ receiptNumber: { contains: search, mode: 'insensitive' } }, { student: { rollNumber: { contains: search, mode: 'insensitive' } } }, { student: { user: { name: { contains: search, mode: 'insensitive' } } } }];
  const [payments, total] = await prisma.$transaction([prisma.payment.findMany({ where, include: { student: { include: { user: { select: { name: true } }, branch: { select: { code: true } } } }, collectedBy: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }), prisma.payment.count({ where })]);
  res.json({ success: true, message: 'Payments fetched', data: { payments: payments.map(p => ({ ...p, _id: p.id, amount: number(p.amount), feeAmount: number(p.feeAmount), balanceAfter: number(p.balanceAfter) })), total, page, pages: Math.ceil(total / limit) } });
});
const getReceiptPdf = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const payment = await prisma.payment.findFirst({ where: { tenantId, id: String(req.params.id) }, include: { student: { include: { user: { select: { name: true } }, branch: { select: { name: true } } } }, collectedBy: { select: { name: true } } } });
  if (!payment) fail(res, 404, 'Receipt not found');
  if (req.user.role === 'student' && payment.student.userId !== req.user.id) fail(res, 403, 'Not authorized to view this receipt');
  const tenant = req.tenant || {};
  const settings = await prisma.collegeSettings.findUnique({ where: { tenantId } });
  const college = {
    name: settings?.collegeName || tenant.name || process.env.COLLEGE_NAME || 'College',
    address: settings?.address || process.env.COLLEGE_ADDRESS || '',
    email: settings?.email || tenant.ownerEmail || '',
    phone: settings?.phone || '',
  };
  const buffer = await buildReceiptPdf({ college, student: { name: payment.student.user.name, rollNumber: payment.student.rollNumber, branch: payment.student.branch?.name, year: payment.student.year, semester: payment.student.semester, section: payment.student.section }, receipt: { number: payment.receiptNumber, date: payment.paymentDate, mode: payment.paymentMode, transactionId: payment.transactionId, academicYear: payment.academicYear }, item: { label: payment.feeHeadLabel, feeAmount: number(payment.feeAmount), paid: number(payment.amount), balance: number(payment.balanceAfter) }, collectedBy: payment.collectedBy?.name });
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${payment.receiptNumber}.pdf"` }); res.send(buffer);
});
const buildAdminFeeSummary = async academicYear => {
  const tenantId = require('../../utils/tenantContext').requireTenantId().toString();
  const [accounts, payments] = await Promise.all([
    prisma.studentFeeAccount.aggregate({ where: { tenantId, academicYear }, _sum: { totalAmount: true, paidAmount: true }, _count: { _all: true } }),
    prisma.payment.groupBy({ by: ['category'], where: { tenantId, academicYear }, _sum: { amount: true } }),
  ]);
  const totalExpected = number(accounts._sum.totalAmount) || 0; const totalCollected = number(accounts._sum.paidAmount) || 0;
  const outstandingAccounts = await prisma.studentFeeAccount.findMany({ where: { tenantId, academicYear }, select: { totalAmount: true, paidAmount: true } });
  const studentsWithPendingFees = outstandingAccounts.filter(a => number(a.paidAmount) < number(a.totalAmount)).length;
  const byHead = await prisma.payment.groupBy({ by: ['feeHeadLabel'], where: { tenantId, academicYear }, _sum: { amount: true }, orderBy: { _sum: { amount: 'desc' } } });
  return { academicYear, totalExpected, totalCollected, totalPending: totalExpected - totalCollected, totalOutstanding: totalExpected - totalCollected, studentsWithPendingFees, collectionByCategory: payments.map(p => ({ category: p.category, amount: number(p._sum.amount) || 0 })), collectionByHead: byHead.map(p => ({ label: p.feeHeadLabel, amount: number(p._sum.amount) || 0 })) };
};
const getFeeReport = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const academicYear = await yearOf(req);
  if (req.user.role === 'hod') {
    if (!req.user.departmentId && !req.user.department) fail(res, 403, 'Your account has no department assigned');
    const departmentId = req.user.departmentId || req.user.department;
    const [students, accounts] = await Promise.all([prisma.student.count({ where: { tenantId, branch: { departmentId } } }), prisma.studentFeeAccount.findMany({ where: { tenantId, academicYear, student: { branch: { departmentId } } }, select: { totalAmount: true, paidAmount: true } })]);
    return res.json({ success: true, message: 'Fee summary fetched', data: { studentsWithPendingFees: accounts.filter(a => number(a.paidAmount) < number(a.totalAmount)).length, totalStudents: students } });
  }
  const data = await buildAdminFeeSummary(academicYear); res.json({ success: true, message: 'Fee report fetched', data });
});

module.exports = { getFeeHeads, getPublicFeeStructure, createFeeHead, updateFeeHead, deleteFeeHead, listStudentFees, getStudentAccount, updateServices, addOtherFeeToAccount, updateHeadAmount, removeOtherFee, getMyFeeAccounts, collectPayment, getReceiptPdf, getPaymentHistory, getAllPayments, getFeeReport, buildAdminFeeSummary, ensureFeeAccount, setStudentService };
