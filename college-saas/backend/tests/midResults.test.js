const test = require("node:test");
const assert = require("node:assert/strict");
const XLSX = require("xlsx");
const { gradeFor, pointsFigure, pointsWords, gpaOf, formatGpa, gpaWords } = require("../utils/grading");
const { parseMidSheet } = require("../utils/midResultSheet");
const { normalizePhone } = require("../utils/phone");

test("grade bands (percentage based, any maximum)", () => {
  assert.deepEqual(gradeFor(30, 30), { grade: "A1", points: 10 });
  assert.deepEqual(gradeFor(27, 30), { grade: "A1", points: 10 }, "exactly 90% is A1 (no float error)");
  assert.deepEqual(gradeFor(26, 30), { grade: "A2", points: 9 });
  assert.deepEqual(gradeFor(63, 70), { grade: "A1", points: 10 }, "63/70 = 90%");
  assert.deepEqual(gradeFor(24, 30), { grade: "A2", points: 9 });
  assert.deepEqual(gradeFor(21, 30), { grade: "B1", points: 8 });
  assert.deepEqual(gradeFor(18, 30), { grade: "B2", points: 7 });
  assert.deepEqual(gradeFor(15, 30), { grade: "C1", points: 6 });
  assert.deepEqual(gradeFor(12, 30), { grade: "C2", points: 5 });
  assert.deepEqual(gradeFor(11, 30), { grade: "D", points: 4 });
  assert.deepEqual(gradeFor(10, 30), { grade: "E", points: 0 });
  assert.deepEqual(gradeFor(0, 30), { grade: "E", points: 0 });
  assert.deepEqual(gradeFor(null, 30, true), { grade: "AB", points: 0 });
  assert.deepEqual(gradeFor(50, 100), { grade: "C1", points: 6 });
  assert.deepEqual(gradeFor(5, 0), { grade: "E", points: 0 }, "nonsense maximum never crashes");
});

test("memo wording matches the reference style: 08 / Eight, 9.5 / Nine Point Five", () => {
  assert.equal(pointsFigure(8), "08");
  assert.equal(pointsFigure(10), "10");
  assert.equal(pointsWords(8), "Eight");
  assert.equal(pointsWords(10), "Ten");
  const gpa = gpaOf([10, 8, 9, 10, 10, 10]); // 57/6 = 9.5
  assert.equal(gpa, 9.5);
  assert.equal(formatGpa(gpa), "9.5");
  assert.equal(gpaWords(gpa), "Nine Point Five");
  assert.equal(gpaWords(10), "Ten");
  assert.equal(gpaWords(8.75), "Eight Point Seven Five");
  assert.equal(gpaOf([]), null);
  assert.equal(formatGpa(null), "-");
  assert.equal(gpaOf([10, 0]), 5, "an absent/failed subject counts as 0 points");
});

const aoa = (rows) => rows;

test("sheet parser: marks, AB, empty cells, name column ignored, Excel row numbers", () => {
  const p = parseMidSheet(aoa([
    ["RollNumber", "Name", "MATHS101", "PHY101"],
    ["26cse001", "Asha", 24, "AB"],
    ["26CSE002", "Ravi", "27.5", ""],
    ["", "", "", ""],
    ["26CSE003", "Sai", "twenty", 10],
  ]));
  assert.deepEqual(p.errors, []);
  assert.deepEqual(p.subjectHeaders, ["MATHS101", "PHY101"]);
  assert.equal(p.rows.length, 3, "blank row skipped");
  assert.deepEqual(p.rows[0], { rowNumber: 2, roll: "26CSE001", cells: [{ header: "MATHS101", marks: 24 }, { header: "PHY101", absent: true }] });
  assert.deepEqual(p.rows[1].cells, [{ header: "MATHS101", marks: 27.5 }], "empty cell = untouched");
  assert.match(p.rows[2].cells[0].error, /not a number/);
  assert.equal(p.rows[2].rowNumber, 5);
});

test("sheet parser: header variants and bad files", () => {
  assert.deepEqual(parseMidSheet([["Roll No", "student name", "M1"], ["A1", "x", 5]]).errors, []);
  assert.deepEqual(parseMidSheet([["roll_number", "M1"], ["A1", 5]]).errors, []);
  assert.match(parseMidSheet([["Name", "M1"], ["x", 5]]).errors[0], /RollNumber/);
  assert.match(parseMidSheet([["RollNumber"], ["A1"]]).errors[0], /No subject columns/);
  assert.match(parseMidSheet([["RollNumber", "M1"]]).errors[0], /no data rows/);
  assert.match(parseMidSheet(null).errors[0], /no data rows/);
});

test("sheet parser works on a real .xlsx file and a .csv", () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["RollNumber", "Name", "MATHS101"], ["26CSE001", "Asha", 24], ["26CSE002", "Ravi", "AB"]]), "Marks");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const rows = XLSX.utils.sheet_to_json(XLSX.read(buf, { type: "buffer" }).Sheets.Marks, { header: 1, defval: "", raw: true });
  const p = parseMidSheet(rows);
  assert.deepEqual(p.errors, []);
  assert.equal(p.rows[0].cells[0].marks, 24);
  assert.equal(p.rows[1].cells[0].absent, true);

  const csv = XLSX.read("RollNumber,MATHS101\n26CSE001,18\n", { type: "string" });
  const crows = XLSX.utils.sheet_to_json(csv.Sheets[csv.SheetNames[0]], { header: 1, defval: "", raw: true });
  assert.equal(parseMidSheet(crows).rows[0].cells[0].marks, 18);
});

test("parent phone validation", () => {
  const { parentFields } = require("../utils/parentFields");
  assert.equal(normalizePhone("+91 98765-43210"), "919876543210");
  assert.deepEqual(parentFields({ fatherName: "  Ram   Kumar ", parentPhone: " 9876543210 " }).value, { fatherName: "Ram Kumar", motherName: "", parentPhone: "9876543210" });
  assert.match(parentFields({ parentPhone: "12345" }).error, /not valid/);
  assert.deepEqual(parentFields({}).value, { fatherName: "", motherName: "", parentPhone: "" }, "parent details are optional");
});

test("publish control: faculty writes always go back to draft; HOD/admin keep the current state", () => {
  const { buildWrite } = require("../utils/midResultPresentation");
  const v = { marks: 27, absent: false, maxMarks: 30 };
  const fac = buildWrite("faculty", v, "u1", "upload");
  assert.equal(fac.$set.status, "draft");
  assert.deepEqual(Object.keys(fac.$unset).sort(), ["publishedAt", "publishedBy"]);
  assert.equal(fac.$set.gradePoints, 10);
  for (const role of ["hod", "admin"]) {
    const w = buildWrite(role, v, "u2", "manual");
    assert.equal(w.$set.status, undefined, "an existing published result stays published");
    assert.deepEqual(w.$setOnInsert, { status: "draft" }, "brand-new results start as draft");
    assert.equal(w.$unset, undefined);
  }
  const absent = buildWrite("admin", { marks: 5, absent: true, maxMarks: 30 }, "u", "manual");
  assert.deepEqual([absent.$set.marks, absent.$set.grade], [null, "AB"]);
});
