const { createHash } = require("node:crypto");
const { fail } = require("../../operations/services/operations");

function resultKey(input) {
  const { branch: branchId, section, examType } = input || {};
  const year = Number(input?.year);
  const semester = Number(input?.semester);
  if (typeof branchId !== "string" || !/^[a-f0-9]{24}$/i.test(branchId) ||
    typeof section !== "string" || !section.trim() || section.length > 32 || !["Mid 1", "Mid 2", "Semester"].includes(examType) ||
    !Number.isInteger(year) || year < 1 || year > 8 || !Number.isInteger(semester) || semester < 1 || semester > 24) {
    throw fail(400, "Choose a valid branch, year, semester, section and exam");
  }
  return { branchId, year, semester, section, examType };
}

const draftWhere = ({ tenantId, branchId, year, semester, section }) => ({
  tenantId, semester, status: "draft", student: { branchId, year, semester, ...(section && { section }) },
});

async function marks(tx, key) {
  const where = draftWhere(key);
  const select = { id: true, maxMarks: true, grade: true, gradePoints: true, updatedAt: true, enteredById: true,
    student: { select: { rollNumber: true } }, subject: { select: { subjectCode: true } } };
  const orderBy = { id: "asc" };
  if (key.examType === "Semester") {
    const rows = await tx.mark.findMany({ where, orderBy, select: { ...select, total: true, internal: true, assignment: true, lab: true, examMarks: true } });
    return rows.map(({ total, ...row }) => ({ ...row, marks: total, absent: false }));
  }
  return tx.midResult.findMany({ where: { ...where, examType: key.examType }, orderBy, select: { ...select, marks: true, absent: true } });
}

function fingerprint(rows) {
  return createHash("sha256").update(JSON.stringify(rows.map((r) => [
    r.id, r.marks, r.maxMarks, r.absent, r.grade, r.gradePoints, r.updatedAt, r.enteredById,
    ...(r.examMarks === undefined ? [] : [r.internal, r.assignment, r.lab, r.examMarks]),
  ]))).digest("hex");
}

async function publicationGate(tx, key, delegated) {
  const { section, ...classKey } = key;
  const reviews = await tx.resultReview.findMany({ where: { ...classKey, ...(section && { section }) }, take: 2 });
  if (!reviews.length) {
    if (delegated) throw fail(409, "Submit the section for leadership review before publishing");
    return null;
  }
  if (!section) throw fail(409, "Publish reviewed results one section at a time");
  const [review] = reviews;
  if (review.state !== "approved" || review.fingerprint !== fingerprint(await marks(tx, key))) {
    throw fail(409, "The current draft needs leadership approval before publication");
  }
  return review;
}

module.exports = { resultKey, draftWhere, marks, fingerprint, publicationGate };
