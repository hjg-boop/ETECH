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
  await syncLateFines(tenantId, account.id);
  const refreshed = await prisma.studentFeeAccount.findFirst({ where: { tenantId, id: account.id }, include: accountInclude });
  res.json({ success: true, message: 'Fee account fetched', data: { student: { ...student, _id: student.id }, account: summarizeAccount({ ...refreshed, _id: refreshed.id }) } });
});
const getMyFeeAccounts = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const student = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id } });
  if (!student) return res.json({ success: true, message: 'Fee accounts fetched', data: [] });
  await ensureFeeAccount(tenantId, student.id, await yearOf(req), req.user.id);
  let accounts = await prisma.studentFeeAccount.findMany({ where: { tenantId, studentId: student.id }, include: { ...accountInclude, scholarships: true, concessions: { where: { status: { in: ["approved", "pending"] } } } }, orderBy: { academicYear: 'desc' } });
  for (const account of accounts) await syncLateFines(tenantId, account.id);
  accounts = await prisma.studentFeeAccount.findMany({ where: { tenantId, studentId: student.id }, include: { ...accountInclude, scholarships: true, concessions: { where: { status: { in: ["approved", "pending"] } } } }, orderBy: { academicYear: 'desc' } });
  res.json({ success: true, message: 'Fee accounts fetched', data: accounts.map(a => ({ ...summarizeAccount({ ...a, _id: a.id }), scholarships: a.scholarships.map((s) => ({ ...s, _id: s.id, awardedAmount: number(s.awardedAmount), receivedAmount: number(s.receivedAmount), pendingAmount: Math.max(0, number(s.awardedAmount) - number(s.receivedAmount)) })), concessions: a.concessions.map((c) => ({ ...c, _id: c.id, amount: number(c.amount) })) })) });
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
    if (!head.label.startsWith("Late fine:")) {
      let applied = amount;
      const installments = await tx.feeInstallment.findMany({ where: { tenantId, accountId: account.id }, orderBy: { sequence: "asc" } });
      for (const installment of installments) {
        const due = Math.max(0, number(installment.amount) - number(installment.paidAmount));
        const portion = Math.min(applied, due);
        if (portion > 0) {
          await tx.feeInstallment.update({ where: { tenantId_id: { tenantId, id: installment.id } }, data: { paidAmount: money(number(installment.paidAmount) + portion) } });
          applied = money(applied - portion);
        }
        if (applied <= 0) break;
      }
    }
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

const syncLateFines = async (tenantId, accountId) => serializable(async (tx) => {
  const installments = await tx.feeInstallment.findMany({ where: { tenantId, accountId }, orderBy: { sequence: "asc" } });
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  for (const item of installments) {
    const due = new Date(item.dueDate); due.setUTCHours(0, 0, 0, 0);
    const unpaid = Math.max(0, number(item.amount) - number(item.paidAmount));
    const daysLate = unpaid > 0 && today > due ? Math.floor((today - due) / 86400000) : 0;
    // Once accrued, a fine remains due even after principal payment; it never
    // silently disappears when a late installment is settled.
    const fine = money(Math.max(number(item.fineAccrued), Math.min(number(item.fineCap), number(item.lateFinePerDay) * daysLate)));
    if (fine !== number(item.fineAccrued)) {
      await tx.feeInstallment.update({ where: { tenantId_id: { tenantId, id: item.id } }, data: { fineAccrued: fine } });
      const label = `Late fine: Installment ${item.sequence}`;
      const fineHead = await tx.feeAccountHead.findFirst({ where: { tenantId, accountId, label } });
      if (fine > 0) {
        if (fineHead) await tx.feeAccountHead.update({ where: { tenantId_id: { tenantId, id: fineHead.id } }, data: { amount: money(number(fineHead.paid) + fine), label } });
        else await tx.feeAccountHead.create({ data: { id: id(), tenantId, accountId, category: "other", label, amount: fine, addedById: null } });
      }
    }
  }
  return refreshTotals(tx, tenantId, accountId);
});

const getInstallments = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const accountId = String(req.params.id);
  const account = await prisma.studentFeeAccount.findFirst({ where: { tenantId, id: accountId } });
  if (!account) fail(res, 404, "Fee account not found");
  await syncLateFines(tenantId, accountId);
  const rows = await prisma.feeInstallment.findMany({ where: { tenantId, accountId }, orderBy: { sequence: "asc" } });
  const items = rows.map((row) => ({ ...row, _id: row.id, amount: number(row.amount), paidAmount: number(row.paidAmount), balance: Math.max(0, number(row.amount) - number(row.paidAmount)), lateFinePerDay: number(row.lateFinePerDay), fineCap: number(row.fineCap), fineAccrued: number(row.fineAccrued) }));
  res.json({ success: true, message: "Installments fetched", data: { installments: items, lateFineTotal: items.reduce((sum, item) => sum + item.fineAccrued, 0) } });
});

const getMyInstallments = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); let studentId;
  if (req.user.role === "student") {
    const student = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id }, select: { id: true } });
    studentId = student?.id;
  } else if (req.user.role === "parent") {
    studentId = String(req.params.studentId || "");
    if (!await prisma.parentChild.findFirst({ where: { tenantId, parentId: req.user.id, studentId }, select: { studentId: true } })) fail(res, 403, "This student is not linked to your parent account");
  }
  if (!studentId) return res.json({ success: true, data: { installments: [], lateFineTotal: 0 } });
  const account = await ensureFeeAccount(tenantId, studentId, await yearOf(req), req.user.id);
  await syncLateFines(tenantId, account.id);
  const rows = await prisma.feeInstallment.findMany({ where: { tenantId, accountId: account.id }, orderBy: { sequence: "asc" } });
  const items = rows.map((row) => ({ ...row, _id: row.id, amount: number(row.amount), paidAmount: number(row.paidAmount), balance: Math.max(0, number(row.amount) - number(row.paidAmount)), lateFinePerDay: number(row.lateFinePerDay), fineCap: number(row.fineCap), fineAccrued: number(row.fineAccrued) }));
  res.json({ success: true, data: { installments: items, lateFineTotal: items.reduce((sum, item) => sum + item.fineAccrued, 0) } });
});

const createInstallmentPlan = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const accountId = String(req.params.id);
  const count = Number(req.body.count); const startDate = new Date(`${String(req.body.firstDueDate || "")}T00:00:00.000Z`);
  const intervalDays = Number(req.body.intervalDays || 30); const lateFinePerDay = money(req.body.lateFinePerDay || 0); const fineCap = money(req.body.fineCap || 0);
  if (![2, 3].includes(count) || !/^\d{4}-\d{2}-\d{2}$/.test(String(req.body.firstDueDate || "")) || !Number.isFinite(startDate.getTime()) || startDate <= new Date(new Date().toISOString().slice(0, 10)) || !Number.isInteger(intervalDays) || intervalDays < 14 || intervalDays > 120) fail(res, 400, "Choose 2–3 installments, a future first due date and a 14–120 day interval");
  if (lateFinePerDay > 1000 || fineCap > 100000) fail(res, 400, "Late fine is outside the allowed limit");
  const account = await prisma.studentFeeAccount.findFirst({ where: { tenantId, id: accountId }, include: { heads: true } });
  if (!account) fail(res, 404, "Fee account not found");
  if (await prisma.feeInstallment.count({ where: { tenantId, accountId } })) fail(res, 409, "An installment plan already exists for this account");
  const principalDue = Math.max(0, account.heads.filter((h) => !h.label.startsWith("Late fine:" )).reduce((sum, h) => sum + number(h.amount) - number(h.paid), 0));
  if (!principalDue) fail(res, 400, "There is no unpaid fee to schedule");
  const cents = Math.round(principalDue * 100); const base = Math.floor(cents / count); const remainder = cents % count;
  const rows = await prisma.$transaction(async (tx) => {
    const created = [];
    for (let i = 0; i < count; i += 1) {
      const dueDate = new Date(startDate); dueDate.setUTCDate(dueDate.getUTCDate() + intervalDays * i);
      created.push(await tx.feeInstallment.create({ data: { id: id(), tenantId, accountId, studentId: account.studentId, sequence: i + 1, dueDate, amount: (base + (i < remainder ? 1 : 0)) / 100, lateFinePerDay, fineCap } }));
    }
    await writeFeeAudit(tx, req, tenantId, "fee_installment_plan_created", "StudentFeeAccount", accountId, { count, principalDue, intervalDays, lateFinePerDay, fineCap });
    return created;
  }, { isolationLevel: "Serializable" });
  res.status(201).json({ success: true, message: "Installment plan created", data: rows.map((row) => ({ ...row, _id: row.id, amount: number(row.amount), paidAmount: number(row.paidAmount) })) });
});

// Spreadsheet-safe, tenant-scoped fee defaulters export. Deliberately bounded
// so a single download cannot exhaust the API process on a large college.
const exportFeeDefaulters = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const academicYear = await yearOf(req);
  const where = { tenantId, academicYear };
  if (req.user.role === 'hod') {
    const departmentId = req.user.departmentId || req.user.department?._id || req.user.department;
    if (!departmentId) fail(res, 403, 'Your account has no department assigned');
    where.student = { branch: { departmentId: String(departmentId) } };
  }
  const accounts = await prisma.studentFeeAccount.findMany({
    where, take: 10001, orderBy: { student: { rollNumber: 'asc' } },
    include: { student: { include: { user: { select: { name: true, email: true, phone: true } }, branch: { select: { code: true } } } } },
  });
  if (accounts.length > 10000) fail(res, 400, 'Narrow the report to a single branch or academic year (maximum 10,000 rows).');
  const quote = (value) => { let s = String(value ?? ''); if (/^[\s]*[=+@-]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const columns = ['Roll number', 'Student', 'Branch', 'Year', 'Section', 'Parent phone', 'Email', 'Academic year', 'Total fee', 'Paid', 'Balance'];
  const rows = accounts.filter((a) => Number(a.totalAmount) > Number(a.paidAmount)).map((a) => [a.student.rollNumber, a.student.user.name, a.student.branch?.code, a.student.year, a.student.section, a.student.parentPhone, a.student.user.email, academicYear, Number(a.totalAmount), Number(a.paidAmount), Number(a.totalAmount) - Number(a.paidAmount)]);
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="fee-defaulters-${academicYear.replace(/[^a-zA-Z0-9-]/g, '-')}.csv"` });
  res.send(`\uFEFF${columns.map(quote).join(',')}\r\n${rows.map((row) => row.map(quote).join(',')).join('\r\n')}`);
});

// Scholarships remain a separate funding ledger; fee concessions are requests
// until an admin (principal's admin account) approves them.
const writeFeeAudit = async (tx, req, tenantId, action, entityType, entityId, meta) => tx.auditLog.create({
  data: { id: id(), tenantId, userId: req.user.id, userName: req.user.name || null,
    role: req.user.role || null, action, module: "fees", entityType, entityId,
    meta, ip: req.ip || null },
});

const getFeeRelief = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req);
  const account = await prisma.studentFeeAccount.findFirst({ where: { tenantId, id: String(req.params.id) }, select: { id: true } });
  if (!account) fail(res, 404, "Fee account not found");
  const [scholarships, concessions] = await Promise.all([
    prisma.scholarshipAward.findMany({ where: { tenantId, accountId: account.id }, orderBy: { createdAt: "desc" } }),
    prisma.feeConcessionRequest.findMany({ where: { tenantId, accountId: account.id }, orderBy: { createdAt: "desc" } }),
  ]);
  const awards = scholarships.map((a) => ({ ...a, _id: a.id, awardedAmount: number(a.awardedAmount), receivedAmount: number(a.receivedAmount), pendingAmount: Math.max(0, number(a.awardedAmount) - number(a.receivedAmount)) }));
  const approvedConcession = concessions.filter((c) => c.status === "approved").reduce((sum, c) => sum + number(c.amount), 0);
  res.json({ success: true, message: "Scholarships and concessions fetched", data: { scholarships: awards, concessions: concessions.map((c) => ({ ...c, _id: c.id, amount: number(c.amount) })), totals: { scholarshipAwarded: awards.reduce((s, a) => s + a.awardedAmount, 0), scholarshipReceived: awards.reduce((s, a) => s + a.receivedAmount, 0), scholarshipPending: awards.reduce((s, a) => s + a.pendingAmount, 0), approvedConcession } } });
});

const addScholarshipAward = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const accountId = String(req.params.id);
  const schemeName = String(req.body.schemeName || "").trim();
  if (!schemeName) fail(res, 400, "Scholarship scheme name is required");
  const awardedAmount = money(req.body.awardedAmount, { allowZero: false });
  const receivedAmount = money(req.body.receivedAmount || 0);
  if (receivedAmount > awardedAmount) fail(res, 400, "Received amount cannot exceed the award amount");
  const account = await prisma.studentFeeAccount.findFirst({ where: { tenantId, id: accountId }, select: { id: true } });
  if (!account) fail(res, 404, "Fee account not found");
  const status = receivedAmount >= awardedAmount ? "received" : receivedAmount > 0 ? "partial" : "pending";
  const award = await prisma.$transaction(async (tx) => {
    const row = await tx.scholarshipAward.create({ data: { id: id(), tenantId, accountId, schemeName, reference: req.body.reference ? String(req.body.reference).trim().slice(0, 120) : null, awardedAmount, receivedAmount, status, notes: req.body.notes ? String(req.body.notes).trim().slice(0, 1000) : null, createdById: req.user.id } });
    await writeFeeAudit(tx, req, tenantId, "scholarship_award_created", "ScholarshipAward", row.id, { schemeName, awardedAmount, receivedAmount });
    return row;
  });
  res.status(201).json({ success: true, message: "Scholarship award recorded", data: { ...award, _id: award.id, awardedAmount: number(award.awardedAmount), receivedAmount: number(award.receivedAmount), pendingAmount: awardedAmount - receivedAmount } });
});

const updateScholarshipReceived = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const awardId = String(req.params.awardId);
  const receivedAmount = money(req.body.receivedAmount);
  const award = await prisma.$transaction(async (tx) => {
    const current = await tx.scholarshipAward.findFirst({ where: { tenantId, id: awardId } });
    if (!current) fail(res, 404, "Scholarship award not found");
    if (receivedAmount > number(current.awardedAmount)) fail(res, 400, "Received amount cannot exceed the award amount");
    const status = receivedAmount >= number(current.awardedAmount) ? "received" : receivedAmount > 0 ? "partial" : "pending";
    const updated = await tx.scholarshipAward.update({ where: { tenantId_id: { tenantId, id: awardId } }, data: { receivedAmount, status } });
    await writeFeeAudit(tx, req, tenantId, "scholarship_receipt_updated", "ScholarshipAward", awardId, { from: number(current.receivedAmount), to: receivedAmount });
    return updated;
  });
  res.json({ success: true, message: "Scholarship receipt updated", data: { ...award, _id: award.id, awardedAmount: number(award.awardedAmount), receivedAmount: number(award.receivedAmount), pendingAmount: number(award.awardedAmount) - number(award.receivedAmount) } });
});

const requestFeeConcession = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const accountId = String(req.params.id);
  const amount = money(req.body.amount, { allowZero: false }); const reason = String(req.body.reason || "").trim();
  if (!reason) fail(res, 400, "A reason is required");
  const row = await prisma.$transaction(async (tx) => {
    const account = await tx.studentFeeAccount.findFirst({ where: { tenantId, id: accountId }, include: { heads: true } });
    if (!account) fail(res, 404, "Fee account not found");
    const outstanding = account.heads.reduce((sum, h) => sum + Math.max(0, number(h.amount) - number(h.paid)), 0);
    const pending = await tx.feeConcessionRequest.aggregate({ where: { tenantId, accountId, status: "pending" }, _sum: { amount: true } });
    if (amount + number(pending._sum.amount || 0) > outstanding) fail(res, 400, "Requested concession exceeds the unpaid fee balance");
    const created = await tx.feeConcessionRequest.create({ data: { id: id(), tenantId, accountId, amount, reason: reason.slice(0, 1000), requestedById: req.user.id } });
    await writeFeeAudit(tx, req, tenantId, "fee_concession_requested", "FeeConcessionRequest", created.id, { accountId, amount, reason: reason.slice(0, 1000) });
    return created;
  }, { isolationLevel: "Serializable" });
  res.status(201).json({ success: true, message: "Concession sent for principal approval; fee stays unchanged until approval", data: { ...row, _id: row.id, amount: number(row.amount) } });
});

const listConcessionRequests = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const status = String(req.query.status || "pending");
  const rows = await prisma.feeConcessionRequest.findMany({ where: { tenantId, ...(status === "all" ? {} : { status }) }, include: { account: { include: { student: { include: { user: { select: { name: true } }, branch: { select: { code: true } } } } } } }, orderBy: { createdAt: "asc" }, take: 200 });
  res.json({ success: true, message: "Concession requests fetched", data: rows.map((r) => ({ ...r, _id: r.id, amount: number(r.amount), student: { name: r.account.student.user.name, rollNumber: r.account.student.rollNumber, branch: r.account.student.branch?.code, academicYear: r.account.academicYear } })) });
});

const reviewFeeConcession = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const requestId = String(req.params.requestId);
  const decision = String(req.body.decision || ""); const reviewNote = String(req.body.reviewNote || "").trim().slice(0, 1000);
  if (!["approved", "rejected"].includes(decision)) fail(res, 400, "Decision must be approved or rejected");
  const result = await prisma.$transaction(async (tx) => {
    const request = await tx.feeConcessionRequest.findFirst({ where: { tenantId, id: requestId }, include: { account: { include: { heads: { orderBy: { createdAt: "asc" } } } } } });
    if (!request) fail(res, 404, "Concession request not found");
    if (request.status !== "pending") fail(res, 409, "This concession request has already been reviewed");
    if (decision === "approved") {
      let remaining = number(request.amount); let principalReduction = 0;
      const heads = [...request.account.heads].sort((a, b) => Number(a.label.startsWith("Late fine:")) - Number(b.label.startsWith("Late fine:")));
      for (const head of heads) {
        const available = Math.max(0, number(head.amount) - number(head.paid));
        const reduction = Math.min(remaining, available);
        if (reduction > 0) {
          await tx.feeAccountHead.update({ where: { tenantId_id: { tenantId, id: head.id } }, data: { amount: money(number(head.amount) - reduction) } });
          if (!head.label.startsWith("Late fine:")) principalReduction = money(principalReduction + reduction);
          remaining = money(remaining - reduction);
        }
        if (remaining <= 0) break;
      }
      if (remaining > 0) fail(res, 409, "Unpaid fee balance changed; refresh and review the request again");
      if (principalReduction > 0) {
        let toReduce = principalReduction;
        const installments = await tx.feeInstallment.findMany({ where: { tenantId, accountId: request.accountId }, orderBy: { sequence: "desc" } });
        for (const installment of installments) {
          const available = Math.max(0, number(installment.amount) - number(installment.paidAmount));
          const reduction = Math.min(toReduce, available);
          if (reduction > 0) {
            await tx.feeInstallment.update({ where: { tenantId_id: { tenantId, id: installment.id } }, data: { amount: money(number(installment.amount) - reduction) } });
            toReduce = money(toReduce - reduction);
          }
          if (toReduce <= 0) break;
        }
        if (toReduce > 0) fail(res, 409, "Installment schedule changed; refresh and review the request again");
      }
      await refreshTotals(tx, tenantId, request.accountId);
    }
    const updated = await tx.feeConcessionRequest.update({ where: { tenantId_id: { tenantId, id: requestId } }, data: { status: decision, reviewedById: req.user.id, reviewedAt: new Date(), reviewNote } });
    await writeFeeAudit(tx, req, tenantId, `fee_concession_${decision}`, "FeeConcessionRequest", requestId, { accountId: request.accountId, amount: number(request.amount), reason: request.reason, reviewNote });
    return updated;
  }, { isolationLevel: "Serializable" });
  res.json({ success: true, message: decision === "approved" ? "Concession approved and applied to unpaid fee items" : "Concession rejected", data: { ...result, _id: result.id, amount: number(result.amount) } });
});

module.exports = { getFeeHeads, getPublicFeeStructure, createFeeHead, updateFeeHead, deleteFeeHead, listStudentFees, getStudentAccount, updateServices, addOtherFeeToAccount, updateHeadAmount, removeOtherFee, getMyFeeAccounts, collectPayment, getReceiptPdf, getPaymentHistory, getAllPayments, getFeeReport, exportFeeDefaulters, getFeeRelief, addScholarshipAward, updateScholarshipReceived, requestFeeConcession, listConcessionRequests, reviewFeeConcession, getInstallments, getMyInstallments, createInstallmentPlan, syncLateFines, buildAdminFeeSummary, ensureFeeAccount, setStudentService };
