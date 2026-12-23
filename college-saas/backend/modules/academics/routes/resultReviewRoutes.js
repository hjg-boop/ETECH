const express = require("express");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect } = require("../../../middleware/authMiddleware");
const { staffAccess } = require("../../../middleware/staffAccess");
const { assertHodOwnsBranch } = require("../services/midResults");
const { leadershipAccess } = require("../../workforce/services/leadershipAccess");
const { fail, reply, serializable } = require("../../operations/services/operations");
const { field, page, pageData, record } = require("../../operations/services/campusWorkflow");
const { resultKey, draftWhere, marks, fingerprint, publicationGate } = require("../services/resultReviews");

const router = express.Router();
const manage = staffAccess("examination_cell");

router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Result reviews are unavailable in support mode"));
  next();
});

router.post("/submit", (req, res, next) => req.user.role === "hod" ? next() : manage(req, res, next), asyncHandler(async (req, res) => {
  const { tenantId, id: submittedById } = req.user;
  const key = { tenantId, ...resultKey(req.body) };
  await assertHodOwnsBranch(req, key.branchId);
  const row = await serializable(async (tx) => {
    const rows = await marks(tx, key);
    if (!rows.length) throw fail(409, "This section has no draft marks to review");
    const hash = fingerprint(rows);
    const existing = await tx.resultReview.findUnique({ where: { tenantId_branchId_year_semester_section_examType: key } });
    if (existing?.fingerprint === hash && ["pending", "approved"].includes(existing.state)) return existing;
    const data = { fingerprint: hash, submittedById, state: "pending", note: null };
    const saved = await tx.resultReview.upsert({
      where: { tenantId_branchId_year_semester_section_examType: key },
      create: { ...key, id: newId(), ...data }, update: data,
    });
    await record(tx, req, "ResultReview", saved.id, "Submitted mid results for leadership review");
    return saved;
  });
  reply(res, "Draft results submitted", { id: row.id, state: row.state });
}));

router.get("/status", (req, res, next) => req.user.role === "hod" ? next() : manage(req, res, next), asyncHandler(async (req, res) => {
  const key = { tenantId: req.user.tenantId, ...resultKey(req.query) };
  await assertHodOwnsBranch(req, key.branchId);
  const row = await prisma.resultReview.findUnique({ where: { tenantId_branchId_year_semester_section_examType: key },
    select: { id: true, state: true, note: true, fingerprint: true } });
  if (!row) return reply(res, "Review status", null);
  const { fingerprint: hash, ...status } = row;
  const current = status.state === "published" || hash === fingerprint(await marks(prisma, key));
  reply(res, "Review status", { ...status, current });
}));

router.post("/publish-semester", manage, asyncHandler(async (req, res) => {
  const key = { tenantId: req.user.tenantId, ...resultKey({ ...req.body, examType: "Semester" }) };
  const changed = await serializable(async (tx) => {
    const review = await publicationGate(tx, key, true);
    const count = await require("../services/academicProgress").publish(tx,draftWhere(key));
    if (!count) throw fail(409, "No draft marks are available to publish");
    await tx.resultReview.update({ where: { id: review.id }, data: { state: "published" } });
    await record(tx, req, "ResultReview", review.id, "Published approved semester results");
    return count;
  });
  reply(res, "Semester results published", { changed });
}));

async function reviewer(req) {
  const allow = await leadershipAccess(req);
  if (!allow.includes("result_review")) throw fail(403, "Result review permission is required");
  return { tenantId: req.user.tenantId, state: "pending", submittedById: { not: req.user.id } };
}

router.get("/:workspace", asyncHandler(async (req, res) => {
  const where = await reviewer(req);
  const rows = await prisma.resultReview.findMany({ where, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], ...page(req),
    select: { id: true, branch: { select: { code: true } }, year: true, semester: true, section: true, examType: true },
  });
  reply(res, "Result review queue", pageData(rows));
}));

router.get("/:workspace/:id", asyncHandler(async (req, res) => {
  const where = await reviewer(req);
  const result = await prisma.$transaction(async (tx) => {
    const row = await tx.resultReview.findFirst({ where: { ...where, id: req.params.id } });
    if (!row) throw fail(404, "Review request unavailable");
    const draft = await marks(tx, row);
    if (draft.some((entry) => entry.enteredById === req.user.id)) throw fail(403, "You cannot review a class containing marks you entered");
    if (row.fingerprint !== fingerprint(draft)) throw fail(409, "Draft marks changed. Ask the examination cell to resubmit.");
    return { version: row.updatedAt.toISOString(), marks: draft.map((entry) => ({
      id: entry.id, rollNumber: entry.student.rollNumber, subject: entry.subject.subjectCode,
      marks: entry.marks, maxMarks: entry.maxMarks, absent: entry.absent, grade: entry.grade,
      ...(row.examType === "Semester" && { internal: entry.internal, assignment: entry.assignment, lab: entry.lab, examMarks: entry.examMarks }),
    })) };
  }, { isolationLevel: "RepeatableRead" });
  reply(res, "Draft marks", result);
}));

router.patch("/:workspace/:id", asyncHandler(async (req, res) => {
  const where = await reviewer(req);
  const { decision, version, note } = req.body || {};
  if (!["approved", "changes_requested"].includes(decision)) throw fail(400, "Choose a review decision");
  const response = field(note, "review notes", 500, decision === "changes_requested");
  await serializable(async (tx) => {
    const row = await tx.resultReview.findFirst({ where: { ...where, id: req.params.id } });
    if (!row || row.updatedAt.toISOString() !== version) throw fail(409, "Review request is unavailable or has changed");
    const draft = await marks(tx, row);
    if (draft.some((entry) => entry.enteredById === req.user.id)) throw fail(403, "You cannot review a class containing marks you entered");
    if (!draft.length || row.fingerprint !== fingerprint(draft)) throw fail(409, "Draft marks changed. Resubmit for review.");
    await tx.resultReview.update({ where: { id: row.id }, data: { state: decision, note: response } });
    await record(tx, req, "ResultReview", row.id, `${req.params.workspace} marked results ${decision}`);
  });
  reply(res, "Review decision saved", {});
}));

module.exports = router;
