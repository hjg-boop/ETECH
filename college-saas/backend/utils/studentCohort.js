'use strict';

function admissionYearFromRoll(rollNumber) {
  const match = String(rollNumber || '').trim().toUpperCase().match(/^(\d{2})[A-Z]/);
  return match ? 2000 + Number(match[1]) : null;
}

function academicStartYear(label) {
  const text = String(label || '').trim();
  const full = text.match(/(?:19|20)\d{2}/);
  if (full) return Number(full[0]);
  const short = text.match(/^(\d{2})\s*[-/]\s*\d{2}$/);
  return short ? 2000 + Number(short[1]) : null;
}

function cohortYearForStudent(student) {
  const year = Number(student?.feeCohortYear ?? student?.admissionYear);
  return Number.isInteger(year) && year >= 1900 ? year : admissionYearFromRoll(student?.rollNumber);
}

function matchesCohort(head, student, academicYear) {
  if (head.cohortAdmissionYear == null) return head.academicYear === academicYear;
  const admissionYear = cohortYearForStudent(student);
  const currentYear = academicStartYear(academicYear);
  const duration = Number(head.cohortDurationYears || 0);
  if (!admissionYear || admissionYear !== Number(head.cohortAdmissionYear) || !currentYear || !duration) return false;
  if (head.branchId && head.branchId !== student.branchId) return false;
  const elapsed = currentYear - admissionYear;
  return elapsed >= 0 && elapsed < duration && Number(student.year || 1) <= duration;
}

function selectApplicableHeads(heads, student, academicYear, category) {
  const candidates = heads.filter((head) => head.category === category && matchesCohort(head, student, academicYear));
  const cohort = candidates.filter((head) => head.cohortAdmissionYear != null);
  const annual = candidates.filter((head) => head.cohortAdmissionYear == null);
  const applicable = category === 'college' && cohort.length ? cohort : cohort.length ? cohort : annual;
  const branchSpecific = applicable.filter((head) => head.branchId === student.branchId);
  const prioritized = (branchSpecific.length ? branchSpecific : applicable.filter((head) => !head.branchId))
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')) || b.academicYear.localeCompare(a.academicYear));
  const latestByName = new Map();
  for (const head of prioritized) {
    const key = String(head.name || '').trim().toLocaleLowerCase();
    if (!latestByName.has(key)) latestByName.set(key, head);
  }
  return [...latestByName.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

module.exports = { admissionYearFromRoll, academicStartYear, cohortYearForStudent, matchesCohort, selectApplicableHeads };
