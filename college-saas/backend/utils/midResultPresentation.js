const { gradeFor, pointsFigure, pointsWords, gpaOf, formatGpa, gpaWords, SCALE_TEXT } = require("./grading");
const EXAM_TYPES = ["Mid 1", "Mid 2"];
const fail = (res, statusCode, message) => { res.status(statusCode); throw new Error(message); };

const parseExam = (res, src) => {
  const semester = Number(src.semester);
  const examType = String(src.examType || "");
  if (!Number.isInteger(semester) || semester < 1 || semester > 10) fail(res, 400, "Choose a semester (1-10)");
  if (!EXAM_TYPES.includes(examType)) fail(res, 400, `Exam type must be one of: ${EXAM_TYPES.join(", ")}`);
  return { semester, examType };
};
const parseMax = (res, v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > 1000) fail(res, 400, "Maximum marks must be a number between 1 and 1000");
  return n;
};

// What to write for one cell. Faculty entries are always (re)set to draft so a published result can't be changed
// silently; HOD/admin edits keep the current state (new records start as draft until someone publishes).
const buildWrite = (role, { marks, absent, maxMarks }, userId, source) => {
  const { grade, points } = gradeFor(marks, maxMarks, absent);
  const set = { marks: absent ? null : marks, absent: Boolean(absent), maxMarks, grade, gradePoints: points, enteredBy: userId, source };
  if (role === "faculty") return { $set: { ...set, status: "draft" }, $unset: { publishedAt: "", publishedBy: "" } };
  return { $set: set, $setOnInsert: { status: "draft" } };
};
function formatMemo(student, semester, examType, results, includeDrafts) {
  results.sort((a, b) => String(a.subject?.subjectCode).localeCompare(String(b.subject?.subjectCode)));
  const rows = results.map((r) => ({
    subjectCode: r.subject?.subjectCode,
    subjectName: r.subject?.subjectName,
    marks: r.marks,
    maxMarks: r.maxMarks,
    absent: r.absent,
    status: r.status || "published",
    grade: r.grade,
    gradePoints: r.gradePoints,
    gradePointsFigure: pointsFigure(r.gradePoints ?? 0),
    gradePointsWords: pointsWords(r.gradePoints ?? 0),
  }));
  const gpa = gpaOf(rows.map((r) => r.gradePoints ?? 0));
  return {
    examType,
    semester,
    student: {
      rollNumber: student.rollNumber,
      name: student.user?.name || "",
      fatherName: student.fatherName || "",
      motherName: student.motherName || "",
      branch: student.branch?.name || "",
      year: student.year,
      section: student.section,
    },
    rows,
    hasDraft: includeDrafts && rows.some((r) => r.status === "draft"),
    gpa: formatGpa(gpa),
    gpaWords: gpaWords(gpa),
    scale: SCALE_TEXT,
  };
}

module.exports = { parseExam, parseMax, buildWrite, formatMemo };
