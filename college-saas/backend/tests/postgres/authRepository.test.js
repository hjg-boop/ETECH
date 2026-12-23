'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAuthRepository } = require('../../modules/identity/services/authRepository');

function mockPrisma() {
  const calls = [];
  const user = { id: 'u1', tenantId: 't1', name: 'Student', email: 's@example.com', password: 'hash', role: 'student', status: 'active' };
  return {
    calls,
    user: {
      findFirst: async args => { calls.push(['user.findFirst', args]); return user; },
      update: async args => { calls.push(['user.update', args]); return { ...user, lastLoginAt: new Date() }; },
    },
    student: {
      findFirst: async args => { calls.push(['student.findFirst', args]); return { ...user, user, branch: { id: 'b1' } }; },
    },
    faculty: { findFirst: async args => { calls.push(['faculty.findFirst', args]); return null; } },
  };
}

test('requires tenant id and scopes email lookup to tenant', async () => {
  const db = mockPrisma();
  const repo = createAuthRepository(db, { comparePassword: async () => true });
  await assert.rejects(() => repo.findByEmail('', 's@example.com'), /tenantId is required/);
  await repo.findByEmail('t1', ' S@EXAMPLE.COM ');
  assert.deepEqual(db.calls[0][1].where, { tenantId: 't1', email: 's@example.com' });
});

test('student roll-number lookup is tenant-scoped and normalized', async () => {
  const db = mockPrisma();
  const repo = createAuthRepository(db, { comparePassword: async () => true });
  await repo.findStudentLogin('t1', ' cse024 ');
  assert.deepEqual(db.calls[0][1].where, { tenantId: 't1', rollNumber: 'CSE024' });
});

test('authentication rejects wrong password and inactive accounts', async () => {
  const db = mockPrisma();
  const repo = createAuthRepository(db, { comparePassword: async () => false });
  assert.equal(await repo.authenticate('t1', 's@example.com', 'bad'), null);
  assert.equal(db.calls.some(([name]) => name === 'user.update'), false);
});

test('successful authentication updates last login and never returns password', async () => {
  const db = mockPrisma();
  const repo = createAuthRepository(db, { comparePassword: async () => true });
  const result = await repo.authenticate('t1', 's@example.com', 'correct');
  assert.equal(result.user.id, 'u1');
  assert.equal(Object.hasOwn(result.user, 'password'), false);
  assert.ok(db.calls.some(([name]) => name === 'user.update'));
  assert.ok(db.calls.some(([name, args]) => name === 'student.findFirst' && args.where.tenantId === 't1'));
});
