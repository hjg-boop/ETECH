'use strict';
const asyncHandler = require('express-async-handler');
const prisma = require('../../services/db/prisma');
const { newId } = require('../../services/db/id');
const { encrypt, decrypt } = require('../../utils/secretBox');
const rzp = require('../../utils/razorpay');
const { toPaise, validateOrderRequest } = require('../../services/onlinePayments');
const { settleOrder } = require('../../services/postgres/onlineSettlement');
const { ensureFeeAccount } = require('./feeController');
const { audit } = require('../../services/postgres/audit');
const { normalizePhone } = require('../../utils/phone');
const { number } = require('../../services/fees/feeRules');

const tenantIdOf = req => String(req.tenant?._id || req.tenant?.id || '');
const fail = (res, code, msg) => { res.status(code); throw new Error(msg); };
const ID = /^[a-f0-9]{24}$/i;
const { currentAcademicYear } = require("../../services/postgres/academicYear");
const mask = id => (id ? `${id.slice(0, 9)}••••${id.slice(-4)}` : '');

const loadCreds = async tenantId => {
  const cfg = await prisma.paymentGateway.findUnique({ where: { tenantId } });
  if (!cfg?.enabled || !cfg.keyId || !cfg.keySecretEnc) return null;
  return { keyId: cfg.keyId, keySecret: decrypt(cfg.keySecretEnc), webhookSecret: cfg.webhookSecretEnc ? decrypt(cfg.webhookSecretEnc) : null };
};

// A student pays for themselves; a parent only for a linked child. Nobody else.
const resolveStudent = async (req, res, tenantId) => {
  if (req.user.role === 'student') {
    const me = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id }, include: { user: { select: { name: true } } } });
    if (!me) fail(res, 404, 'Student profile not found');
    return me;
  }
  if (req.user.role === 'parent') {
    const id = String(req.body?.studentId || req.query?.studentId || '');
    const link = ID.test(id) && await prisma.parentChild.findFirst({ where: { tenantId, parentId: req.user.id, studentId: id } });
    if (!link) fail(res, 403, 'This student is not linked to your account');
    return prisma.student.findFirst({ where: { tenantId, id }, include: { user: { select: { name: true } } } });
  }
  return fail(res, 403, 'Only students and parents can pay fees online');
};

const webhookUrl = req => `${process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}`}/api/online-fees/webhook/${tenantIdOf(req)}`;

const getConfig = asyncHandler(async (req, res) => {
  const cfg = await prisma.paymentGateway.findUnique({ where: { tenantId: tenantIdOf(req) } });
  res.json({ success: true, message: 'Online payments', data: {
    configured: Boolean(cfg?.keyId && cfg?.keySecretEnc), enabled: Boolean(cfg?.enabled), keyId: mask(cfg?.keyId),
    mode: cfg?.keyId?.startsWith('rzp_live_') ? 'live' : cfg?.keyId ? 'test' : null, hasWebhookSecret: Boolean(cfg?.webhookSecretEnc), webhookUrl: webhookUrl(req) } });
});

const saveConfig = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const { keyId, keySecret, webhookSecret, enabled } = req.body || {};
  const cfg = await prisma.paymentGateway.findUnique({ where: { tenantId } });
  const nextKeyId = String(keyId || cfg?.keyId || '').trim();
  if (!/^rzp_(test|live)_[A-Za-z0-9]{8,}$/.test(nextKeyId)) fail(res, 400, 'Enter the Razorpay Key ID (it starts with rzp_test_ or rzp_live_).');
  let secret = keySecret ? String(keySecret).trim() : null;
  if (!secret) { if (!cfg?.keySecretEnc) fail(res, 400, 'Enter the Razorpay Key Secret.'); secret = decrypt(cfg.keySecretEnc); }
  try { await rzp.callWith({ keyId: nextKeyId, keySecret: secret }, 'GET', '/orders?count=1'); }
  catch (e) { fail(res, 400, `Razorpay did not accept these keys: ${e.message.replace(/^Razorpay: /, '')}`); }
  const turnOn = enabled === true;
  const hasWebhook = Boolean(webhookSecret || cfg?.webhookSecretEnc);
  if (turnOn && !hasWebhook) fail(res, 400, 'Add the webhook secret too, so payments are confirmed even if the payer closes the page.');
  const data = { keyId: nextKeyId, keySecretEnc: encrypt(secret), enabled: turnOn, ...(webhookSecret ? { webhookSecretEnc: encrypt(String(webhookSecret).trim()) } : {}) };
  await prisma.paymentGateway.upsert({ where: { tenantId }, create: { id: newId(), tenantId, ...data }, update: data });
  await audit(req, tenantId, { action: `${turnOn ? 'Enabled' : 'Saved'} online fee payments (${nextKeyId.startsWith('rzp_live_') ? 'live' : 'test'})`, module: 'fees', entityType: 'PaymentGateway' });
  res.json({ success: true, message: turnOn ? 'Online payments are ON' : 'Saved. Online payments are OFF.', data: { enabled: turnOn } });
});

const listOrders = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req);
  const items = await prisma.onlineOrder.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' }, take: 100, include: { student: { select: { rollNumber: true, user: { select: { name: true } } } } } });
  res.json({ success: true, message: 'Orders', data: items.map(o => ({ _id: o.id, student: o.student.user.name, rollNumber: o.student.rollNumber, label: o.headLabel, amount: number(o.amount), status: o.status, error: o.error, createdAt: o.createdAt, hasPayment: Boolean(o.paymentId) })) });
});

const retryOrder = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req);
  const order = ID.test(String(req.params.id)) ? await prisma.onlineOrder.findFirst({ where: { tenantId, id: String(req.params.id) } }) : null;
  if (!order || order.status !== 'failed' || !order.paymentId) fail(res, 400, 'Only a failed order that has a payment can be retried.');
  const creds = await loadCreds(tenantId); if (!creds) fail(res, 400, 'Online payments are not set up.');
  const r = await settleOrder(tenantId, creds, order, order.paymentId, { allowFailed: true });
  await audit(req, tenantId, { action: `Retried online payment settlement: ${r.status}`, module: 'fees', entityType: 'OnlineOrder', entityId: order.id });
  res.json({ success: r.status === 'paid', message: r.status === 'paid' ? 'Payment recorded.' : `Still not recorded: ${r.error || r.status}`, data: { status: r.status } });
});

const getOptions = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const student = await resolveStudent(req, res, tenantId);
  const cfg = await prisma.paymentGateway.findUnique({ where: { tenantId } });
  await ensureFeeAccount(tenantId, student.id, await currentAcademicYear(tenantId), req.user.id);
  const accounts = await prisma.studentFeeAccount.findMany({ where: { tenantId, studentId: student.id }, orderBy: { academicYear: 'desc' }, include: { heads: true } });
  const heads = accounts.flatMap(a => a.heads.filter(h => number(h.amount) - number(h.paid) > 0).map(h => ({ accountId: a.id, academicYear: a.academicYear, headId: h.id, label: h.label, amount: number(h.amount), paid: number(h.paid), balance: number(h.amount) - number(h.paid) })));
  res.json({ success: true, message: 'Options', data: { enabled: Boolean(cfg?.enabled && cfg.keyId), mode: cfg?.keyId?.startsWith('rzp_live_') ? 'live' : 'test', heads } });
});

const createOrder = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req);
  const creds = await loadCreds(tenantId); if (!creds) fail(res, 400, 'Online payment is not available for this college yet.');
  const student = await resolveStudent(req, res, tenantId);
  const accountId = String(req.body?.accountId || ''), headId = String(req.body?.headId || ''); const amount = Number(req.body?.amount);
  if (!ID.test(accountId) || !ID.test(headId)) fail(res, 400, 'Choose a fee item to pay.');
  const head = await prisma.feeAccountHead.findFirst({ where: { tenantId, id: headId, accountId, account: { studentId: student.id } } });
  const problem = validateOrderRequest(head && { label: head.label, amount: number(head.amount), paid: number(head.paid) }, amount);
  if (problem) fail(res, 400, problem);
  let order;
  try { order = await rzp.callWith(creds, 'POST', '/orders', { amount: toPaise(amount), currency: 'INR', receipt: `fee_${Date.now().toString(36)}`, notes: { tenantId, studentId: student.id, headId } }); }
  catch (e) { return fail(res, 502, `Could not start the payment: ${e.message.replace(/^Razorpay: /, '')}`); }
  await prisma.onlineOrder.create({ data: { id: newId(), tenantId, studentId: student.id, accountId, headId, headLabel: head.label, amount, razorpayOrderId: order.id, paidById: req.user.id } });
  const phone = normalizePhone(student.parentPhone);
  res.status(201).json({ success: true, message: 'Order created', data: { keyId: creds.keyId, orderId: order.id, amount: toPaise(amount), currency: 'INR', name: req.tenant?.name, description: `${head.label} - ${student.user?.name || ''}`.trim(), prefill: { name: student.user?.name, contact: phone ? `+${phone}` : undefined } } });
});

const verifyPayment = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req);
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
  const creds = await loadCreds(tenantId); if (!creds) fail(res, 400, 'Online payment is not available.');
  const order = await prisma.onlineOrder.findFirst({ where: { tenantId, razorpayOrderId: String(orderId || '') } });
  if (!order || order.paidById !== req.user.id) fail(res, 404, 'Payment not found.');
  if (!rzp.verifyPaymentSignature(orderId, paymentId, signature, creds.keySecret)) fail(res, 400, 'The payment could not be verified.');
  const r = await settleOrder(tenantId, creds, order, String(paymentId));
  if (r.status === 'paid' || r.status === 'already_paid') {
    const done = r.payment || (await prisma.onlineOrder.findFirst({ where: { tenantId, id: order.id }, include: { paymentRef: true } }))?.paymentRef;
    await audit(req, tenantId, { action: 'Online fee payment recorded', module: 'fees', entityType: 'OnlineOrder', entityId: order.id, meta: { razorpayPaymentId: String(paymentId) } });
    return res.json({ success: true, message: 'Payment received. Thank you!', data: { status: 'paid', receiptNumber: done?.receiptNumber, paymentId: done?.id } });
  }
  if (r.status === 'in_progress') return res.json({ success: true, message: 'Your payment is being confirmed. Please check your receipts in a minute.', data: { status: 'processing' } });
  return res.status(409).json({ success: false, message: r.status === 'failed' ? 'Your payment was received but could not be recorded automatically. The college has been flagged; you do not need to pay again.' : `Payment not completed: ${r.error || r.status}`, data: { status: r.status } });
});

// Public; authenticated ONLY by the HMAC over the raw body, using the secret of the tenant named in the URL.
const webhook = asyncHandler(async (req, res) => {
  const tenantId = String(req.params.tenantId || '');
  if (!ID.test(tenantId)) return res.status(404).json({ success: false, message: 'Not found' });
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true } });
  if (!tenant) return res.status(404).json({ success: false, message: 'Not found' });
  const creds = await loadCreds(tenantId);
  if (!creds?.webhookSecret || !rzp.verifyWebhookSignature(req.rawBody, req.get('x-razorpay-signature'), creds.webhookSecret)) return res.status(400).json({ success: false, message: 'Invalid signature' });
  const event = req.body?.event; const entity = req.body?.payload?.payment?.entity;
  if (!['payment.captured', 'order.paid', 'payment.authorized'].includes(event) || !entity?.order_id) return res.json({ success: true, message: 'Ignored' });
  const order = await prisma.onlineOrder.findFirst({ where: { tenantId, razorpayOrderId: String(entity.order_id) } });
  if (!order) {
    const admissionPayment = await prisma.admissionPayment.findFirst({ where: { tenantId, razorpayOrderId: String(entity.order_id) } });
    if (!admissionPayment) return res.json({ success: true, message: 'Not one of ours' });
    if (event !== 'payment.captured' || entity.status !== 'captured' || Number(entity.amount) !== Math.round(Number(admissionPayment.amount) * 100)) return res.json({ success: true, message: 'Application payment is not captured yet' });
    await require('../../services/postgres/operations').serializable(async (tx) => {
      const current = await tx.admissionPayment.findFirst({ where: { tenantId, id: admissionPayment.id } });
      if (current.status === 'paid') return;
      await tx.admissionPayment.update({ where: { tenantId_id: { tenantId, id: current.id } }, data: { status: 'paid', razorpayPaymentId: String(entity.id) } });
      await tx.admissionEnquiry.update({ where: { tenantId_id: { tenantId, id: admissionPayment.applicationId } }, data: { applicationFeeStatus: 'paid' } });
    });
    await audit(null, tenantId, { action: 'Application fee paid by webhook', module: 'admissions', entityType: 'AdmissionPayment', entityId: admissionPayment.id, meta: { razorpayPaymentId: String(entity.id) } });
    return res.json({ success: true, message: 'Application payment recorded' });
  }
  const r = await settleOrder(tenantId, creds, order, String(entity.id));
  await audit(null, tenantId, { action: `Webhook ${event}: ${r.status}`, module: 'fees', entityType: 'OnlineOrder', entityId: order.id, meta: { razorpayPaymentId: String(entity.id) } });
  res.json({ success: true, message: r.status });
});

module.exports = { getConfig, saveConfig, listOrders, retryOrder, getOptions, createOrder, verifyPayment, webhook };
