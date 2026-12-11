'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { admissionYearFromRoll, academicStartYear, matchesCohort, selectApplicableHeads } = require('../utils/studentCohort');

test('reads admission cohort from roll numbers such as 24CSE002', () => {
  assert.equal(admissionYearFromRoll('24CSE002'), 2024);
  assert.equal(admissionYearFromRoll('101'), null);
});

test('parses full and abbreviated academic-year labels', () => {
  assert.equal(academicStartYear('2026-27'), 2026);
  assert.equal(academicStartYear('24/25'), 2024);
});

test('keeps the same admission cohort fee active during the configured course years', () => {
  const fee = { academicYear: '2024-25', category: 'college', cohortAdmissionYear: 2024, cohortDurationYears: 4, branchId: 'cse' };
  const student = { rollNumber: '24CSE002', branchId: 'cse', year: 3 };
  assert.equal(matchesCohort(fee, student, '2026-27'), true);
  assert.equal(matchesCohort(fee, student, '2028-29'), false);
  assert.equal(matchesCohort(fee, { ...student, branchId: 'ece' }, '2026-27'), false);
});

test('chooses a branch-specific cohort rate and prevents duplicate same-name charging', () => {
  const heads = [
    { id: 'global', name: 'College Fee', category: 'college', academicYear: '2024-25', cohortAdmissionYear: 2024, cohortDurationYears: 4, branchId: null, defaultAmount: 15000 },
    { id: 'branch', name: 'College Fee', category: 'college', academicYear: '2024-25', cohortAdmissionYear: 2024, cohortDurationYears: 4, branchId: 'cse', defaultAmount: 16000 },
    { id: 'lab', name: 'Lab Fee', category: 'other', academicYear: '2026-27', cohortAdmissionYear: null, branchId: null, defaultAmount: 800 },
  ];
  const student = { admissionYear: 2024, branchId: 'cse', year: 3 };
  assert.deepEqual(selectApplicableHeads(heads, student, '2026-27', 'college').map((head) => head.id), ['branch']);
  assert.deepEqual(selectApplicableHeads(heads, student, '2026-27', 'other').map((head) => head.id), ['lab']);
});
