'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { money, validateCategory, validatePaymentMode, receiptNumber, summarizeAccount } = require('../../modules/finance/services/feeRules');
const fs = require('node:fs');
const path = require('node:path');
const schema = fs.readFileSync(path.join(__dirname, '../../prisma/schema.prisma'), 'utf8');
const routes = fs.readFileSync(path.join(__dirname, '../../modules/finance/routes/feeRoutes.js'), 'utf8');
const onlineRoutes = fs.readFileSync(path.join(__dirname, '../../modules/finance/routes/onlineFeeRoutes.js'), 'utf8');

test('money accepts finite INR values and rounds to paise', () => {
  assert.equal(money('120.456'), 120.46);
  assert.equal(money(0), 0);
  assert.throws(() => money(-1));
  assert.throws(() => money('NaN'));
  assert.throws(() => money(0, { allowZero: false }));
});

test('fee categories and payment modes are allow-listed', () => {
  assert.equal(validateCategory('hostel'), 'hostel');
  assert.equal(validatePaymentMode('UPI'), 'UPI');
  assert.throws(() => validateCategory('unapproved'));
  assert.throws(() => validatePaymentMode('Crypto'));
});

test('receipt numbers are unique-looking and carry a year prefix', () => {
  const a = receiptNumber(new Date('2026-12-02T00:00:00Z'));
  const b = receiptNumber(new Date('2026-12-02T00:00:00Z'));
  assert.match(a, /^RCPT-2026-[A-F0-9]{10}$/);
  assert.notEqual(a, b);
});

test('account summaries derive outstanding balances without mutating input', () => {
  const source = { id: 'a', totalAmount: '1000.00', paidAmount: '250.00', heads: [{ id: 'h', amount: '500.00', paid: '250.00' }] };
  const out = summarizeAccount(source);
  assert.equal(out.balance, 750);
  assert.equal(out.heads[0].balance, 250);
  assert.equal(source.heads[0].balance, undefined);
});

test('finance schema enforces tenant-scoped composite keys and fixed-precision money', () => {
  for (const model of ['FeeHead', 'StudentFeeAccount', 'FeeAccountHead', 'Payment']) {
    const start = schema.indexOf(`model ${model} {`);
    assert.notEqual(start, -1, `${model} model exists`);
    const end = schema.indexOf('\n}', start);
    const body = schema.slice(start, end);
    assert.match(body, /tenantId/);
    assert.match(body, /@@unique\(\[tenantId, id\]\)/);
  }
  assert.match(schema, /Decimal\s+@db\.Decimal\(12, 2\)/);
  assert.match(schema, /@@unique\(\[tenantId, studentId, academicYear\]\)/);
  assert.match(schema, /@@unique\(\[tenantId, receiptNumber\]\)/);
});

test('fee routes use the PostgreSQL principal directly', () => {

  assert.match(routes, /protectPostgres/);
  assert.match(onlineRoutes, /controllers\/onlineFeeController/);
  assert.match(onlineRoutes, /protectPostgres/);
});
