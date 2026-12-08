import assert from "node:assert/strict";
const { memoBody } = await import("../src/utils/memo.js");

const base = {
  examType: "Mid 1", semester: 3,
  student: { rollNumber: "26CSE045", name: "Priya Kumar", fatherName: "Ramesh Kumar", motherName: "", branch: "CSE", year: 2, section: "A" },
  rows: [
    { subjectCode: "MA201", subjectName: "Maths", marks: 29, maxMarks: 30, absent: false, grade: "A1", gradePoints: 10, gradePointsFigure: "10", gradePointsWords: "Ten" },
    { subjectCode: "CS205", subjectName: "Discrete", marks: null, maxMarks: 30, absent: true, grade: "AB", gradePoints: 0, gradePointsFigure: "00", gradePointsWords: "Zero" },
  ],
  gpa: "5", gpaWords: "Five", scale: [{ grade: "A1", from: 90, points: 10 }],
};

const html = memoBody(base, "Acme College");
assert.ok(html.includes("Acme College") && html.includes("Memorandum of Subject Wise Performance"));
assert.ok(html.includes("29 / 30") && html.includes(">10<") && html.includes("Ten"), "marks, points in figures and in words");
assert.ok(html.includes("AB"), "absent shown");
assert.ok(html.includes("GRADE POINT AVERAGE") && html.includes("Five"));
assert.ok(html.includes("Ramesh Kumar") && html.includes("MOTHER'S NAME"));

// hostile data must never become markup
const evil = memoBody({ ...base, student: { ...base.student, name: '<img src=x onerror=alert(1)>', fatherName: "\"><script>x</script>" } }, "<b>College</b>");
assert.ok(!evil.includes("<img src=x") && !evil.includes("<script>") && !evil.includes("<b>College</b>"), "all values are escaped");

// nothing uploaded yet
const empty = memoBody({ ...base, rows: [] }, "Acme");
assert.ok(empty.includes("No Mid 1 results") && !empty.includes("GRADE POINT AVERAGE"));
console.log("memo: all assertions passed");
