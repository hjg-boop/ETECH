const {fundingInclude,headAllocation,readFunding}=require("../../services/fees/scholarshipAllocation");
'use strict';
const asyncHandler = require('express-async-handler');
const prisma = require('../../services/db/prisma');
const { newId } = require('../../services/db/id');
const { encrypt, decrypt } = require('../../utils/secretBox');
const gateway = require('../../services/paymentGateway');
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

const loadCreds = async (tenantId, existing = false) => gateway.fromConfig(await prisma.paymentGateway.findUnique({where:{tenantId}}),{existing});

// A student pays for themselves; a parent only for a linked child. Nobody else.
const resolveStudent = async (req, res, tenantId) => {
  if (req.user.role === 'student') {
    const me = await prisma.student.findFirst({ where: { tenantId, userId: req.user.id }, include: { user: { select: { name: true, email: true } } } });
    if (!me) fail(res, 404, 'Student profile not found');
    return me;
  }
  if (req.user.role === 'parent') {
    const id = String(req.body?.studentId || req.query?.studentId || '');
    const link = ID.test(id) && await prisma.parentChild.findFirst({ where: { tenantId, parentId: req.user.id, studentId: id } });
    if (!link) fail(res, 403, 'This student is not linked to your account');
    return prisma.student.findFirst({ where: { tenantId, id }, include: { user: { select: { name: true, email: true } } } });
  }
  return fail(res, 403, 'Only students and parents can pay fees online');
};

const webhookUrl = req => `${process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}`}/api/online-fees/webhook/${tenantIdOf(req)}`;

const getConfig = asyncHandler(async (req, res) => {
  const cfg = await prisma.paymentGateway.findUnique({ where: { tenantId: tenantIdOf(req) } });
  res.json({ success: true, message: 'Online payments', data: {
    configured: Boolean(cfg?.keyId && cfg?.keySecretEnc), enabled: Boolean(cfg?.enabled), keyId: mask(cfg?.keyId),
    provider: cfg?.provider || 'razorpay', mode: cfg?.keyId ? gateway.modeOf(cfg) : null, hasWebhookSecret: Boolean(cfg?.webhookSecretEnc), webhookUrl: webhookUrl(req) } });
});

const saveConfig = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const {keyId,keySecret,webhookSecret,enabled,provider='razorpay',mode} = req.body || {};
  if(!gateway.providers.includes(provider)) fail(res,400,'Unknown payment provider');
  const cfg=await prisma.paymentGateway.findUnique({where:{tenantId}});
  const same=cfg?.provider===provider;
  const nextKeyId=String(keyId||(same?cfg?.keyId:'')||'').trim();
  if(!nextKeyId||nextKeyId.length>200|| (provider==='razorpay'&&!/^rzp_(test|live)_[A-Za-z0-9]{8,}$/.test(nextKeyId))) fail(res,400,'Enter a valid gateway key ID');
  const secret=String(keySecret|| (same&&cfg?.keySecretEnc?decrypt(cfg.keySecretEnc):'')).trim();
  if(!secret||secret.length>512)fail(res,400,'Enter the gateway secret');
  const next={provider,keyId:nextKeyId,keySecret:secret,mode:provider==='razorpay'?null:mode};
  if(!['test','live'].includes(gateway.modeOf(next)))fail(res,400,'Select a payment mode');
  if(enabled===true) gateway.enabledForNew(next);
  const wh=String(webhookSecret||(same&&cfg?.webhookSecretEnc?decrypt(cfg.webhookSecretEnc):'')).trim();
  if(enabled&&provider==='razorpay'&&!wh)fail(res,400,'Add the webhook secret');
  if(provider==='razorpay'&&enabled) {try{await gateway.testCredentials(next);}catch{fail(res,400,'Razorpay did not accept these keys');}}
  const previous=cfg?.keySecretEnc?gateway.fromConfig(cfg,{existing:true}):null;
  if(previous && gateway.orderFields(previous).gatewayFingerprint!==gateway.orderFields(next).gatewayFingerprint){
    const [fees,applications,wallets]=await Promise.all([
      prisma.onlineOrder.count({where:{tenantId,status:{in:['created','processing','failed']}}}),
      prisma.admissionPayment.count({where:{tenantId,status:'created'}}),
      prisma.canteenTopup.count({where:{tenantId,status:{in:['creating','creation_unknown','created','credited','refund_pending','disputed']}}})
    ]);
    if(fees+applications+wallets)fail(res,409,'Reconcile existing payments and wallet liabilities before changing provider, keys or mode');
  }
  const data={provider,mode:next.mode,keyId:nextKeyId,keySecretEnc:encrypt(secret),webhookSecretEnc:wh?encrypt(wh):null,enabled:enabled===true};
  await prisma.paymentGateway.upsert({where:{tenantId},create:{id:newId(),tenantId,...data},update:data});
  await audit(req,tenantId,{action:'Saved payment gateway '+provider+' ('+gateway.modeOf(next)+')',module:'fees',entityType:'PaymentGateway'});
  res.json({success:true,message:enabled?'Gateway saved. Verify a sandbox payment before use.':'Saved. Online payments are OFF.',data:{enabled:enabled===true}});
});

const listOrders = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req);
  const items = await prisma.onlineOrder.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' }, take: 100, include: { student: { select: { rollNumber: true, user: { select: { name: true } } } } } });
  res.json({ success: true, message: 'Orders', data: items.map(o => ({ _id: o.id, student: o.student.user.name, rollNumber: o.student.rollNumber, label: o.headLabel, amount: number(o.amount), status: o.status, error: o.error, createdAt: o.createdAt, hasPayment: Boolean(o.paymentId) })) });
});

const reconciliation=asyncHandler(async(req,res)=>{
 const tenantId=tenantIdOf(req);
 const rows=await prisma.onlineOrder.findMany({where:{tenantId,status:{in:["paid","failed","created"]}},
   select:{id:true,razorpayOrderId:true,paymentId:true,paymentRefId:true,status:true,amount:true,createdAt:true},
   orderBy:{createdAt:"desc"},take:1000});
 const findings=rows.filter(o=>(o.status==="paid"&&(!o.paymentId||!o.paymentRefId))||o.status==="failed"||
   (o.status==="created"&&Date.now()-o.createdAt.getTime()>3600000));
 await audit(null,tenantId,{module:"payments",action:"Payment reconciliation report viewed"});
 res.json({success:true,data:{checked:rows.length,limit:1000,findings:findings.map(o=>({...o,amount:Number(o.amount)})),
   scope:"Local ledger consistency only. Verify provider settlements separately."}});
});
const retryOrder = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req);
  const order = ID.test(String(req.params.id)) ? await prisma.onlineOrder.findFirst({ where: { tenantId, id: String(req.params.id) } }) : null;
  if (!order || order.status !== 'failed' || !order.paymentId) fail(res, 400, 'Only a failed order that has a payment can be retried.');
  const creds = await loadCreds(tenantId,true); if (!creds) fail(res, 400, 'Online payments are not set up.');
  const r = await settleOrder(tenantId, creds, order, order.paymentId, { allowFailed: true });
  await audit(req, tenantId, { action: `Retried online payment settlement: ${r.status}`, module: 'fees', entityType: 'OnlineOrder', entityId: order.id });
  res.json({ success: r.status === 'paid', message: r.status === 'paid' ? 'Payment recorded.' : `Still not recorded: ${r.error || r.status}`, data: { status: r.status } });
});

const getOptions = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req); const student = await resolveStudent(req, res, tenantId);
  const cfg = await prisma.paymentGateway.findUnique({ where: { tenantId } });
  await ensureFeeAccount(tenantId, student.id, await currentAcademicYear(tenantId), req.user.id);
  const accounts = await prisma.studentFeeAccount.findMany({ where: { tenantId, studentId: student.id }, orderBy: { academicYear: 'desc' }, include: fundingInclude });
  const heads = accounts.flatMap(a => headAllocation(a).filter(h => h.balance > 0).map(h => ({ accountId: a.id, academicYear: a.academicYear, headId: h.id, label: h.label, amount: number(h.amount), paid: number(h.paid), balance:h.balance })));
  res.json({ success: true, message: 'Options', data: { enabled: Boolean(cfg?.enabled && cfg.keyId), provider: cfg?.provider || 'razorpay', mode: gateway.modeOf(cfg||{}), heads } });
});

const createOrder = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req);
  const creds = await loadCreds(tenantId); if (!creds) fail(res, 400, 'Online payment is not available for this college yet.');
  const student = await resolveStudent(req, res, tenantId);
  const accountId = String(req.body?.accountId || ''), headId = String(req.body?.headId || ''); const amount = Number(req.body?.amount);
  if (!ID.test(accountId) || !ID.test(headId)) fail(res, 400, 'Choose a fee item to pay.');
  const head = await prisma.feeAccountHead.findFirst({ where: { tenantId, id: headId, accountId, account: { studentId: student.id } } });
  const funded=head && headAllocation(await readFunding(prisma,tenantId,accountId)).find(h=>h.id===headId);
  const problem = validateOrderRequest(funded && {label:head.label,amount:funded.balance,paid:0},amount);
  if (problem) fail(res, 400, problem);
  let order;
  const id=newId();
  try { order = await gateway.createOrder(creds,{id,amount:toPaise(amount),receipt:'fee_'+id,notes:{tenantId,studentId:student.id,headId},tenantId,kind:'fee',customer:{name:student.user.name,email:student.user.email,phone:student.parentPhone||student.phone}}); }
  catch (e) { return fail(res,e.statusCode||502,e.statusCode===400?e.message:'Could not start the payment. Check gateway setup.'); }
  await prisma.onlineOrder.create({ data: { id, tenantId, studentId: student.id, accountId, headId, headLabel: head.label, amount, razorpayOrderId: order.id,...gateway.orderFields(creds), paidById: req.user.id } });
  const phone = normalizePhone(student.parentPhone);
  res.status(201).json({ success: true, message: 'Order created', data: { ...gateway.publicCheckout(creds,order), amount: toPaise(amount), currency: 'INR', name: req.tenant?.name, description: `${head.label} - ${student.user?.name || ''}`.trim(), prefill: { name: student.user?.name, contact: phone ? `+${phone}` : undefined } } });
});

const verifyPayment = asyncHandler(async (req, res) => {
  const tenantId = tenantIdOf(req);
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
  const creds = await loadCreds(tenantId,true); if (!creds) fail(res, 400, 'Online payment is not available.');
  const order = await prisma.onlineOrder.findFirst({ where: { tenantId, razorpayOrderId: String(orderId || '') } });
  if (!order || order.paidById !== req.user.id) fail(res, 404, 'Payment not found.');
  gateway.assertOrder(order,creds);
  const verified=await gateway.verifyClient(creds,orderId,paymentId,signature);
  const r = await settleOrder(tenantId, creds, order, String(verified.id));
  if (r.status === 'paid' || r.status === 'already_paid') {
    const done = r.payment || (await prisma.onlineOrder.findFirst({ where: { tenantId, id: order.id }, include: { paymentRef: true } }))?.paymentRef;
    await audit(req, tenantId, { action: 'Online fee payment recorded', module: 'fees', entityType: 'OnlineOrder', entityId: order.id, meta: { providerPaymentId: String(verified.id) } });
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
  const creds = await loadCreds(tenantId,true);
  if(!creds)return res.status(400).json({success:false,message:'Gateway not configured'});
  const {event,payment:entity}=gateway.webhook(creds,req);
  if (!['payment.captured','order.paid','payment.authorized'].includes(event)||!entity?.order_id) return res.json({success:true,message:'Ignored'});
  const order = await prisma.onlineOrder.findFirst({ where: { tenantId, razorpayOrderId: String(entity.order_id) } });
  if (!order) {
    const admissionPayment = await prisma.admissionPayment.findFirst({ where: { tenantId, razorpayOrderId: String(entity.order_id) } });
    if (!admissionPayment) return res.json({ success: true, message: 'Not one of ours' });
    gateway.assertOrder(admissionPayment,creds);
    const confirmed=creds.provider==='razorpay'?entity:await gateway.fetchPayment(creds,entity.order_id,entity.id);
    if (event !== 'payment.captured' || confirmed.status !== 'captured' || confirmed.currency!=='INR' || confirmed.amount !== toPaise(admissionPayment.amount)) return res.json({ success: true, message: 'Application payment is not captured yet' });
    await require('../../services/postgres/operations').serializable(async (tx) => {
      const current = await tx.admissionPayment.findFirst({ where: { tenantId, id: admissionPayment.id } });
      if (current.status === 'paid') return;
      const application=await tx.admissionEnquiry.findFirst({where:{tenantId,id:current.applicationId}});
      if(application.applicationFeeStatus==='paid')throw require('../../services/postgres/operations').fail(409,'Application already paid; reconcile duplicate payment');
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

module.exports = { reconciliation, getConfig, saveConfig, listOrders, retryOrder, getOptions, createOrder, verifyPayment, webhook };
