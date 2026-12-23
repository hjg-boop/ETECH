'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

// Load only the transaction helper against an isolated Prisma double.
// Restore the require cache immediately so other tests never see the double.
const dbPath = require.resolve('../services/db/prisma');
const opsPath = require.resolve('../modules/operations/services/operations');
const previousDb = require.cache[dbPath];
const previousOps = require.cache[opsPath];
const db = { $transaction: async () => { throw new Error('Unexpected transaction'); } };
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
delete require.cache[opsPath];
const { serializable } = require(opsPath);
if (previousDb) require.cache[dbPath] = previousDb; else delete require.cache[dbPath];
if (previousOps) require.cache[opsPath] = previousOps; else delete require.cache[opsPath];

const conflict = () => Object.assign(new Error('Aborted transaction'), { code: 'P2034' });

test('serializable retries aborted transactions beyond three attempts and preserves isolation and options', async t => {
  let attempts = 0;
  const work = async tx => tx.result;
  const transaction = t.mock.method(db, '$transaction', async (callback, options) => {
    assert.equal(callback, work);
    assert.deepEqual(options, { isolationLevel: 'Serializable', timeout: 10000 });
    attempts += 1;
    if (attempts < 5) throw conflict();
    return callback({ result: 'committed' });
  });
  assert.equal(await serializable(work, { timeout: 10000 }), 'committed');
  assert.equal(transaction.mock.callCount(), 5);
});

test('serializable never retries a business rule or unique constraint rejection', async t => {
  const rejections = [
    Object.assign(new Error('Insufficient balance'), { statusCode: 409 }),
    Object.assign(new Error('Duplicate request'), { code: 'P2002' }),
  ];
  let rejected;
  const transaction = t.mock.method(db, '$transaction', async () => { throw rejected; });
  for (const [index, error] of rejections.entries()) {
    rejected = error;
    await assert.rejects(serializable(async () => {}), actual => actual === error);
    assert.equal(transaction.mock.callCount(), index + 1);
  }
});

test('serializable returns a bounded conflict after exhausting all retries', async t => {
  const transaction = t.mock.method(db, '$transaction', async () => { throw conflict(); });
  await assert.rejects(serializable(async () => {}), error =>
    error.statusCode === 409 && error.message === 'Records changed during this operation. Try again.');
  assert.equal(transaction.mock.callCount(), 6);
});
