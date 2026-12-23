const test = require("node:test");
const assert = require("node:assert/strict");
const { buildHallTicketsPdf, buildReportCardPdf } = require("../utils/academicPdfs");
const { gpa } = require("../modules/academics/controllers/academicDocController");

const college = { name: "Acme College", address: "Somewhere", phone: "1", email: "a@b.c", logo: null };
const student = { name: "A", rollNumber: "R1", branch: "CSE", year: 2, semester: 3, section: "A", fatherName: "F" };
const exams = [{ subjectName: "Maths", subjectCode: "M1", date: new Date("2026-12-03"), time: "10:00", room: "R1" }];

test("hall tickets: a valid PDF, one page per student", async () => {
  const one = await buildHallTicketsPdf([{ college, examName: "Mid 1", student, photo: null, exams }]);
  assert.equal(one.slice(0, 5).toString(), "%PDF-");
  const pages = (b) => (b.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
  assert.equal(pages(one), 1);
  const three = await buildHallTicketsPdf([1, 2, 3].map(() => ({ college, examName: "Mid 1", student, photo: null, exams })));
  assert.equal(pages(three), 3);
});

test("hall tickets cope with long names, many subjects and missing fields", async () => {
  const many = Array.from({ length: 14 }, (_, i) => ({ subjectName: `A very long subject name number ${i} that goes on and on`, subjectCode: `C${i}`, date: new Date("2026-12-03"), time: undefined, room: undefined }));
  const b = await buildHallTicketsPdf([{ college: { name: "X".repeat(90) }, examName: "Mid 2", student: { ...student, name: "N".repeat(80) }, photo: null, exams: many }]);
  assert.equal(b.slice(0, 5).toString(), "%PDF-");
});

test("report card: a valid PDF", async () => {
  const rows = [{ code: "M1", name: "Maths", credits: 4, internal: 20, assignment: 9, lab: 0, exam: 50, total: 79, max: 100, grade: "A", points: 8 }];
  const b = await buildReportCardPdf({ college, semester: 3, student, photo: null, rows, sgpa: 8, cgpa: 8, result: "PASS" });
  assert.equal(b.slice(0, 5).toString(), "%PDF-");
});

test("SGPA/CGPA are credit-weighted", () => {
  assert.equal(gpa([{ credits: 4, points: 10 }, { credits: 2, points: 7 }]), 9);
  assert.equal(gpa([{ credits: 3, points: 8 }, { credits: 3, points: 0 }]), 4);
  assert.equal(gpa([]), null);
});
