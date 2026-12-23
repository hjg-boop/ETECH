'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gradeFor, validDate } = require('../../utils/teachingRules');

test('grade calculation preserves the legacy grade bands', () => {
  assert.deepEqual(gradeFor(95, 100), { min: 90, grade: 'O', points: 10 });
  assert.deepEqual(gradeFor(85, 100), { min: 80, grade: 'A+', points: 9 });
  assert.deepEqual(gradeFor(74, 100), { min: 70, grade: 'A', points: 8 });
  assert.deepEqual(gradeFor(39, 100), { min: 0, grade: 'F', points: 0 });
});

test('date validation rejects malformed and impossible calendar dates', () => {
  assert.equal(validDate('2026-12-02'), true);
  assert.equal(validDate('2026-02-30'), false);
  assert.equal(validDate('02-12-2026'), false);
  assert.equal(validDate(''), false);
});

test('teaching routes select PostgreSQL handlers directly', () => {
  for (const file of ['attendanceRoutes.js', 'timetableRoutes.js', 'examRoutes.js', 'marksRoutes.js']) {
    const source = fs.readFileSync(path.join(__dirname, '../../modules', file === 'attendanceRoutes.js' ? 'attendance' : 'academics', 'routes', file), 'utf8');

    assert.match(source, /controllers\/teachingController/);
    assert.match(source, /protectPostgres/);
  }
});

test('PostgreSQL teaching models are tenant-scoped and uniquely keyed', () => {
  const schema = fs.readFileSync(path.join(__dirname, '../../prisma/schema.prisma'), 'utf8');
  for (const model of ['AttendanceSession', 'TimetableSlot', 'Exam', 'Mark']) {
    const block = schema.split(`model ${model} {`)[1]?.split('\n}')[0];
    assert.ok(block, `${model} model exists`);
    assert.match(block, /tenantId\s+String/);
    assert.match(block, /@@unique\(\[tenantId, id\]\)/);
    if (model === 'AttendanceSession') assert.match(block, /@@unique\(\[tenantId, branchId, year, semester, section, subjectId, date, periodNumber\]\)/);
    assert.match(block, /tenant\s+Tenant/);
  }
});
