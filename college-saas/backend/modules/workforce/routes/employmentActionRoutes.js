const express = require("express");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { staffAccess, staffRoles } = require("../../../middleware/staffAccess");
const { leadershipAccess } = require("../services/leadershipAccess");
const { fail, reply, serializable } = require("../../operations/services/operations");
const { day, field, today, page, pageData, record } = require("../../operations/services/campusWorkflow");

const router = express.Router();
const hr = staffAccess("hr_manager");
const handle = (fn) => asyncHandler((req, res) => fn(req, res, req.user.tenantId));
const recent = [{ createdAt: "desc" }, { id: "desc" }];
const staff = { role: { in: staffRoles }, status: "active" };
const employee = { select: { name: true } };
const visible = { notes: true, proposedById: true, reviewedById: true, reviewNote: true };
const approvedTerms = { kind: { in: ["initial", "renewal"] }, status: "approved" };
const approvedProbation = { kind: "probation", status: "approved" };

router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  return req.impersonatedBy ? next(fail(403, "Employment records are unavailable in support mode")) : next();
});

async function verifyReviewer(req) {
  if (req.params.workspace === "admin" && req.user.role === "admin") return;
  if (!(await leadershipAccess(req)).includes("employment_terms")) throw fail(403, "Employment review permission is required");
}

async function validate(tx, action, ownId) {
  const { tenantId, userId, previousId, kind, startsOn, endsOn, probationUntil, outcome } = action;
  const scope = { tenantId, userId };
  if (!await tx.user.findFirst({ where: { tenantId, id: userId, ...staff }, select: { id: true } })) {
    throw fail(404, "Active employee not found");
  }
  if (await tx.employmentAction.findFirst({ where: { ...scope, status: "submitted", id: { not: ownId ?? "" } }, select: { id: true } })) {
    throw fail(409, "An employment proposal is already awaiting review");
  }
  const latest = await tx.employmentAction.findFirst({ where: { ...scope, ...approvedTerms }, orderBy: [{ startsOn: "desc" }, ...recent] });
  if (kind === "initial") {
    if (latest) throw fail(409, "An initial appointment already exists");
    if (endsOn && endsOn < startsOn) throw fail(400, "Contract end cannot precede the start");
    if (probationUntil && (probationUntil < startsOn || (endsOn && probationUntil > endsOn))) {
      throw fail(400, "Probation must end within the appointment");
    }
    return;
  }
  if (!latest || latest.id !== previousId) throw fail(409, "Select the employee's latest approved appointment");
  const reviews = await tx.employmentAction.findMany({
    where: { ...scope, ...approvedProbation, previousId }, orderBy: [{ reviewedAt: "desc" }, ...recent],
    select: { outcome: true, probationUntil: true }, take: 1,
  });
  const lastReview = reviews[0];
  const due = lastReview?.probationUntil || latest.probationUntil;
  const resolved = !due || lastReview?.outcome === "confirmed" || lastReview?.outcome === "not_confirmed";
  if (kind === "renewal") {
    if (!latest.endsOn) throw fail(409, "A fixed-term contract is required");
    if (!resolved || lastReview?.outcome === "not_confirmed") throw fail(409, "Confirm probation before renewing the contract");
    if (startsOn <= latest.endsOn || endsOn < startsOn) throw fail(400, "Renewal must start after the current contract ends");
    return;
  }
  if (resolved || latest.startsOn > today()) throw fail(409, "This appointment has no active probation");
  if (outcome === "extended" && (probationUntil <= due || (latest.endsOn && probationUntil > latest.endsOn))) {
    throw fail(400, "Extend probation beyond its current due date and within the appointment");
  }
}

router.get("/employees", hr, handle(async (req, res, tenantId) => {
  const search = field(req.query.search, "employee name", 120, false);
  const rows = await prisma.user.findMany({
    where: { tenantId, ...staff, id: { not: req.user.id }, ...(search && { name: { contains: search, mode: "insensitive" } }) },
    select: {
      id: true, name: true, email: true,
      employmentActions: { where: approvedTerms, orderBy: [{ startsOn: "desc" }, ...recent], take: 1,
        select: { id: true, startsOn: true, endsOn: true, probationUntil: true } },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }], ...page(req),
  });
  reply(res, "Active employees", pageData(rows));
}));

router.get("/mine", authorize(...staffRoles), handle(async (req, res, tenantId) => {
  const rows = await prisma.employmentAction.findMany({
    where: { tenantId, userId: req.user.id, status: "approved" }, omit: visible, orderBy: recent, ...page(req),
  });
  reply(res, "My employment terms", pageData(rows));
}));

router.get("/", hr, handle(async (req, res, tenantId) => {
  const rows = await prisma.employmentAction.findMany({
    where: { tenantId, userId: { not: req.user.id } }, include: { user: employee }, orderBy: recent, ...page(req),
  });
  reply(res, "Employment history", pageData(rows));
}));

router.get("/due", hr, handle(async (req, res, tenantId) => {
  const now = today();
  const limit = new Date(now.getTime() + 30 * 86400000);
  const rows = await prisma.$queryRaw`
    SELECT term.id, u.name, 'contract' AS kind, term."endsOn" AS due
    FROM employment_actions term JOIN users u ON u.id = term."userId" AND u."tenantId" = term."tenantId"
    WHERE term."tenantId" = ${tenantId} AND term."userId" <> ${req.user.id} AND u.status = 'active'
      AND term.kind IN ('initial', 'renewal') AND term.status = 'approved'
      AND term."endsOn" <= ${limit}
      AND NOT EXISTS (SELECT 1 FROM employment_actions successor WHERE successor."previousId" = term.id
        AND successor."tenantId" = term."tenantId" AND successor."userId" = term."userId"
        AND successor.kind = 'renewal' AND successor.status = 'approved')
    UNION ALL
    SELECT term.id, u.name, 'probation' AS kind, COALESCE(review."probationUntil", term."probationUntil") AS due
    FROM employment_actions term JOIN users u ON u.id = term."userId" AND u."tenantId" = term."tenantId"
    LEFT JOIN LATERAL (SELECT p.outcome, p."probationUntil" FROM employment_actions p
      WHERE p."previousId" = term.id AND p."tenantId" = term."tenantId" AND p."userId" = term."userId"
        AND p.kind = 'probation' AND p.status = 'approved'
      ORDER BY p."reviewedAt" DESC, p."createdAt" DESC, p.id DESC LIMIT 1) review ON true
    WHERE term."tenantId" = ${tenantId} AND term."userId" <> ${req.user.id} AND u.status = 'active'
      AND term.kind = 'initial' AND term.status = 'approved'
      AND COALESCE(review.outcome, 'extended') = 'extended'
      AND COALESCE(review."probationUntil", term."probationUntil") <= ${limit}
    ORDER BY due, id, kind LIMIT 26 OFFSET ${page(req).skip}
  `;
  reply(res, "Upcoming and overdue employment reviews", pageData(rows));
}));

router.post("/", hr, handle(async (req, res, tenantId) => {
  const { userId, kind, previousId, startsOn, endsOn, probationUntil, outcome, reference, notes } = req.body || {};
  if (typeof userId !== "string" || !["initial", "renewal", "probation"].includes(kind)) throw fail(400, "Choose an employee and action");
  if (userId === req.user.id) throw fail(403, "Another employee must prepare your employment proposal");
  if (kind !== "initial" && typeof previousId !== "string") throw fail(400, "Choose the previous appointment");
  if (kind === "probation" && !["confirmed", "extended", "not_confirmed"].includes(outcome)) throw fail(400, "Choose a probation outcome");
  const action = {
    id: newId(), tenantId, userId, kind, previousId: kind === "initial" ? null : previousId,
    startsOn: kind === "probation" ? null : day(startsOn, "start date"),
    endsOn: kind === "renewal" || (kind === "initial" && endsOn) ? day(endsOn, "end date") : null,
    probationUntil: (kind === "initial" && probationUntil) || (kind === "probation" && outcome === "extended")
      ? day(probationUntil, "probation due date") : null,
    outcome: kind === "probation" ? outcome : null,
    reference: field(reference, "signed document or review reference", 200),
    notes: field(notes, "review notes", 2000), proposedById: req.user.id,
  };
  const saved = await serializable(async (tx) => {
    await validate(tx, action);
    const row = await tx.employmentAction.create({ data: action });
    await record(tx, req, "EmploymentAction", row.id, `Submitted ${kind}`);
    return row;
  }).catch((error) => {
    if (error.code === "P2002") throw fail(409, "An employment proposal is already awaiting review");
    throw error;
  });
  reply(res, "Proposal submitted", saved, 201);
}));

router.get("/review/:workspace", handle(async (req, res, tenantId) => {
  await verifyReviewer(req);
  const rows = await prisma.employmentAction.findMany({
    where: { tenantId, status: "submitted", userId: { not: req.user.id }, proposedById: { not: req.user.id } },
    orderBy: recent, include: { user: employee }, ...page(req),
  });
  reply(res, "Employment review queue", pageData(rows));
}));

router.patch("/review/:workspace/:id", handle(async (req, res, tenantId) => {
  await verifyReviewer(req);
  const { decision, note } = req.body || {};
  if (!["approved", "returned"].includes(decision)) throw fail(400, "Choose an approval decision");
  const reviewNote = field(note, "decision note", 1000);
  await serializable(async (tx) => {
    const row = await tx.employmentAction.findFirst({ where: { tenantId, id: req.params.id } });
    if (!row) throw fail(404, "Employment proposal not found");
    if ([row.userId, row.proposedById].includes(req.user.id)) throw fail(403, "An independent reviewer must decide");
    if (row.status !== "submitted") throw fail(409, "The proposal has already been reviewed");
    if (decision === "approved") await validate(tx, row, row.id);
    await tx.employmentAction.update({ where: { id: row.id }, data: {
      status: decision, reviewNote, reviewedAt: new Date(), reviewedById: req.user.id,
    } });
    if (decision === "approved") await tx.notification.create({ data: {
      id: newId(), tenantId, userId: row.userId, type: "employment", title: "Employment record updated",
      message: "Open My Employment Terms to see the approved update.", link: "/staff/my-employment",
    } });
    await record(tx, req, "EmploymentAction", row.id, `Employment ${row.kind} ${decision}`);
  });
  reply(res, "Employment decision saved", {});
}));

module.exports = router;
