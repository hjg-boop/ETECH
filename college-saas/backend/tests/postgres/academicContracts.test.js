'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const prisma = require('../../services/db/prisma');
const pg = require('../../modules/academics/controllers/academicController');

const original = {};
function stub(path, fn) {
  const parts = path.split('.'); let target = prisma;
  for (const part of parts.slice(0, -1)) target = target[part];
  const key = parts[parts.length - 1];
  if (!(path in original)) original[path] = target[key];
  target[key] = fn;
}
function restore() {
  for (const [path, value] of Object.entries(original)) {
    const parts = path.split('.'); let target = prisma;
    for (const part of parts.slice(0, -1)) target = target[part];
    target[parts[parts.length - 1]] = value;
  }
  for (const key of Object.keys(original)) delete original[key];
}
function response() {
  return { statusCode: 200, body: null, status(n) { this.statusCode = n; return this; }, json(v) { this.body = v; return this; } };
}
async function invoke(handler, req) {
  const res = response(); let error;
  await handler(req, res, (e) => { error = e; });
  if (error) throw error;
  return res;
}

test('department listing always scopes by the resolved tenant', async () => {
  let args;
  stub('department.findMany', async (v) => { args = v; return []; });
  try {
    const res = await invoke(pg.getDepartments, { tenant: { _id: 'tenant_A' }, user: { role: 'admin' } });
    assert.deepEqual(args.where, { tenantId: 'tenant_A' });
    assert.equal(res.body.success, true);
  } finally { restore(); }
});

test('HOD branch listing is restricted to the HOD department and tenant', async () => {
  let args;
  stub('branch.findMany', async (v) => { args = v; return []; });
  try {
    await invoke(pg.getBranches, { tenant: { _id: 'tenant_A' }, user: { role: 'hod', departmentId: 'dept_A' }, query: {} });
    assert.deepEqual(args.where, { tenantId: 'tenant_A', departmentId: 'dept_A' });
  } finally { restore(); }
});

test('assignment creation rejects a branch not found inside the current tenant', async () => {
  let args;
  stub('branch.findFirst', async (v) => { args = v; return null; });
  try {
    const res = response(); let error;
    await pg.createAssignment({ tenant: { _id: 'tenant_A' }, user: { id: 'user_A', role: 'admin' }, body: { faculty: 'faculty_B', branch: 'branch_B', subject: 'subject_B', year: 1, semester: 1, section: 'A' } }, res, (e) => { error = e; });
    assert.deepEqual(args.where, { tenantId: 'tenant_A', id: 'branch_B' });
    assert.equal(error?.statusCode, 400);
    assert.equal(error?.message, 'Invalid branch');
  } finally { restore(); }
});
