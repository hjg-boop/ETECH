'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { makeSettler, toPaise, validateOrderRequest } = require('../../services/onlinePayments');
const rzp = require('../../utils/razorpay');
const { encrypt, decrypt } = require('../../utils/secretBox');
const schema = fs.readFileSync(path.join(__dirname, '../../prisma/schema.prisma'), 'utf8');
const ctrl = fs.readFileSync(path.join(__dirname, '../../modules/finance/controllers/onlineFeeController.js'), 'utf8');

const body = m => { const s = schema.indexOf(`model ${m} {`); return schema.slice(s, schema.indexOf('\n}', s)); };

test('gateway + order models are tenant-scoped, decimal-based and idempotency-keyed', () => {
  assert.match(body('PaymentGateway'), /tenantId\s+String\s+@unique/);
  const o = body('OnlineOrder');
  assert.match(o, /razorpayOrderId\s+String\s+@unique/);
  assert.match(o, /@@unique\(\[tenantId, paymentId\]\)/);
  assert.match(o, /@@unique\(\[tenantId, paymentRefId\]\)/);
  assert.match(o, /Decimal\(12, 2\)/);
  assert.match(body('AuditLog'), /tenantId/);
});

test('every PG online controller query is tenant-filtered; no client tenant id is trusted', () => {
  assert.doesNotMatch(ctrl, /req\.(body|query|headers)[^;]*tenant/i);
  for (const m of ctrl.matchAll(/prisma\.(onlineOrder|paymentGateway|studentFeeAccount|feeAccountHead|student|parentChild)\.(findFirst|findMany)\(\{ where: \{([^}]*)/g)) assert.match(m[3], /tenantId/, m[0].slice(0, 80));
});

test('secrets round-trip through AES-GCM and tampering is rejected', () => {
  process.env.JWT_SECRET = 'x'.repeat(32);
  const enc = encrypt('rzp_secret_value');
  assert.notEqual(enc, 'rzp_secret_value');
  assert.equal(decrypt(enc), 'rzp_secret_value');
  assert.throws(() => decrypt(enc.slice(0, -2) + 'AA'));
});

test('payment and webhook signatures verify; forged ones fail', () => {
  const sig = crypto.createHmac('sha256', 'sec').update('order_1|pay_1').digest('hex');
  assert.equal(rzp.verifyPaymentSignature('order_1', 'pay_1', sig, 'sec'), true);
  assert.equal(rzp.verifyPaymentSignature('order_1', 'pay_2', sig, 'sec'), false);
  const raw = Buffer.from('{"event":"payment.captured"}');
  const wsig = crypto.createHmac('sha256', 'wh').update(raw).digest('hex');
  assert.equal(rzp.verifyWebhookSignature(raw, wsig, 'wh'), true);
  assert.equal(rzp.verifyWebhookSignature(raw, wsig, 'other'), false);
  assert.equal(rzp.verifyWebhookSignature(raw, '', 'wh'), false);
});

test('order validation rejects overpayment, fractions of a paisa and paid-up items', () => {
  const head = { label: 'Tuition', amount: 1000, paid: 400 };
  assert.equal(validateOrderRequest(head, 600), null);
  assert.match(validateOrderRequest(head, 601), /more than the balance/);
  assert.match(validateOrderRequest(head, 10.123), /2 decimal/);
  assert.match(validateOrderRequest({ ...head, paid: 1000 }, 10), /fully paid/);
  assert.equal(toPaise(10.1), 1010);
});

// In-memory fake of the DB-facing deps: proves "recorded at most once" under duplicate/concurrent delivery.
const fakeEnv = (gp) => {
  const order = { _id: 'o1', razorpayOrderId: 'order_1', amount: 500, status: 'created' };
  const recorded = [];
  const deps = {
    claim: async (_id, pid, { allowFailed }) => { if (order.status === 'created' || (allowFailed && order.status === 'failed')) { order.status = 'processing'; return true; } return false; },
    reload: async () => ({ ...order }),
    fetchPayment: async () => { await new Promise(r => setTimeout(r)); return gp; },
    capture: async () => ({}),
    record: async () => { recorded.push(1); order.status = 'paid'; return { payment: { _id: 'p1' } }; },
    markPaid: async () => {}, markFailed: async (_i, m) => { order.status = 'failed'; order.error = m; }, release: async () => { order.status = 'created'; },
  };
  return { order, recorded, settle: makeSettler(deps) };
};

test('webhook + browser verify racing records exactly one payment', async () => {
  const { order, recorded, settle } = fakeEnv({ id: 'pay_1', order_id: 'order_1', amount: 50000, status: 'captured', method: 'upi' });
  const results = await Promise.all([settle(order, 'pay_1'), settle(order, 'pay_1'), settle(order, 'pay_1')]);
  assert.equal(recorded.length, 1);
  assert.equal(results.filter(r => r.status === 'paid').length, 1);
  assert.ok(results.every(r => ['paid', 'in_progress', 'already_paid'].includes(r.status)));
  assert.equal((await settle(order, 'pay_1')).status, 'already_paid');
});

test('wrong amount or foreign order id is never recorded', async () => {
  for (const gp of [{ id: 'pay_1', order_id: 'order_1', amount: 100, status: 'captured' }, { id: 'pay_1', order_id: 'order_X', amount: 50000, status: 'captured' }]) {
    const { order, recorded, settle } = fakeEnv(gp);
    const r = await settle(order, 'pay_1');
    assert.equal(r.status, 'failed'); assert.equal(recorded.length, 0);
  }
});

test('an uncaptured payment releases the order so it can be retried', async () => {
  const { order, recorded, settle } = fakeEnv({ id: 'pay_1', order_id: 'order_1', amount: 50000, status: 'created' });
  assert.equal((await settle(order, 'pay_1')).status, 'not_completed');
  assert.equal(order.status, 'created'); assert.equal(recorded.length, 0);
});

test('the online-fee routes use PostgreSQL auth and keep the public signed webhook', () => {
  const routes = fs.readFileSync(path.join(__dirname, '../../modules/finance/routes/onlineFeeRoutes.js'), 'utf8');
  assert.match(routes, /protectPostgres/); assert.match(routes, /webhook\/:tenantId/);
  assert.ok(routes.indexOf('webhook') < routes.indexOf('router.use(protectPostgres'));
});
