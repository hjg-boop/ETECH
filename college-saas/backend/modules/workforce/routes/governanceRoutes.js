const { Prisma } = require("@prisma/client");
const { reportPeriod } = require("../../data/services/reportPeriod");
const express = require("express");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { staffRoles } = require("../../../middleware/staffAccess");
const { leadershipAccess } = require("../services/leadershipAccess");
const { fail, reply, serializable } = require("../../operations/services/operations");
const { field, today, page, pageData, record } = require("../../operations/services/campusWorkflow");
const { settings, input, money } = require("../services/governanceRules");

const router = express.Router();
const handle = (fn) => asyncHandler(async (req, res) => fn(req, res, req.user.tenantId));
const labels = { department: { select: { name: true, code: true } }, owner: { select: { name: true } } };
const attendance = { select: { userId: true, response: true, user: { select: { name: true } } },
  orderBy: { user: { name: "asc" } } };

router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Leadership records are unavailable in support mode"));
  next();
});

async function manage(req) {
  const { workspace, kind } = req.params;
  const config = Object.hasOwn(settings, kind) ? settings[kind] : null;
  if (!config) throw fail(404, "Unknown leadership workflow");
  if (workspace === "admin" && req.user.role === "admin") return config;
  if (!(await leadershipAccess(req)).includes(config.permission)) throw fail(403, "This workflow permission is required");
  return config;
}

router.get("/mine", handle(async (req, res, tenantId) => {
  if (!staffRoles.includes(req.user.role)) throw fail(403, "Staff account required");
  const rows = await prisma.governanceRecord.findMany({
    where: { tenantId, OR: [
      { kind: "meeting", attendees: { some: { userId: req.user.id } } },
      { ownerId: req.user.id, kind: "task" },
      { ownerId: req.user.id, kind: "faculty_development" },
      { ownerId: req.user.id, kind: "appraisal", state: "approved" },
    ] },
    include: { ...labels, attendees: { where: { userId: req.user.id }, select: { response: true } } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...page(req),
  });
  reply(res, "My leadership records", pageData(rows));
}));

router.put("/mine/:id/rsvp", handle(async (req, res, tenantId) => {
  if (!staffRoles.includes(req.user.role)) throw fail(403, "Staff account required");
  const { response } = req.body || {};
  if (!["accepted", "declined"].includes(response)) throw fail(400, "Choose whether you will attend");
  await serializable(async (tx) => {
    const { count } = await tx.meetingAttendee.updateMany({
      where: { tenantId, meetingId: req.params.id, userId: req.user.id, meeting: { kind: "meeting", state: "scheduled" } },
      data: { response, respondedAt: new Date() },
    });
    if (!count) throw fail(404, "Active meeting invitation not found");
    await record(tx, req, "GovernanceRecord", req.params.id, `Meeting invitation ${response}`);
  });
  reply(res, "Meeting response saved", {});
}));

router.post("/mine/:id/complete", handle(async (req, res, tenantId) => {
  if (!staffRoles.includes(req.user.role)) throw fail(403, "Staff account required");
  const note = field(req.body?.note, "completion note", 1000);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.governanceRecord.updateMany({
      where: { tenantId, id: req.params.id, ownerId: req.user.id, kind: "task", state: "assigned" },
      data: { state: "completed", decisionNote: note },
    });
    if (!count) throw fail(409, "Assigned task not found");
    await record(tx, req, "GovernanceRecord", req.params.id, "Completed assigned task");
  });
  reply(res, "Task completed", {});
}));

router.post("/mine/development", authorize("faculty"), handle(async (req, res, tenantId) => {
  const body = req.body || {};
  const payload = input.faculty_development(body);
  const saved = await serializable(async (tx) => {
    const profile = await tx.faculty.findFirst({ where: { tenantId, userId: req.user.id }, select: { departmentId: true } });
    if (!profile?.departmentId) throw fail(409, "A faculty department is required");
    const row = await tx.governanceRecord.create({ data: {
      id: newId(), tenantId, kind: "faculty_development", state: "submitted",
      createdById: req.user.id, ownerId: req.user.id, departmentId: profile.departmentId, payload,
      title: field(body.title, "activity title", 150), details: field(body.details, "activity details", 2000),
    } });
    await record(tx, req, "GovernanceRecord", row.id, "Submitted faculty development evidence");
    return row;
  });
  reply(res, "Development evidence submitted", saved, 201);
}));

router.put("/mine/development/:id", authorize("faculty"), handle(async (req, res, tenantId) => {
  const body = req.body || {};
  const payload = input.faculty_development(body);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.governanceRecord.updateMany({
      where: { tenantId, ownerId: req.user.id, createdById: req.user.id, id: req.params.id, kind: "faculty_development", state: "returned" },
      data: { payload, state: "submitted", details: field(body.details, "revised details", 2000), decisionNote: null },
    });
    if (!count) throw fail(409, "A returned record is required");
    await record(tx, req, "GovernanceRecord", req.params.id, "Resubmitted faculty development evidence");
  });
  reply(res, "Development evidence resubmitted", {});
}));

router.get("/:workspace/:kind", handle(async (req, res, tenantId) => {
  const config = await manage(req);
  const [rows, departments] = await Promise.all([
    prisma.governanceRecord.findMany({
      where: { tenantId, kind: req.params.kind }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { ...labels, ...(req.params.kind === "meeting" && { attendees: attendance }) }, ...page(req),
    }),
    config.department ? prisma.department.findMany({ where: { tenantId }, select: { id: true, code: true, name: true }, orderBy: { code: "asc" } }) : [],
  ]);
  reply(res, "Leadership records", { ...pageData(rows), departments });
}));

router.get("/:workspace/:kind/owners", handle(async (req, res, tenantId) => {
  if (!(await manage(req)).owner) throw fail(404, "This workflow has no staff assignment");
  const search = field(req.query.search, "staff search", 120, false);
  const rows = await prisma.user.findMany({
    where: { tenantId, status: "active", role: { in: ["appraisal", "faculty_development"].includes(req.params.kind) ? ["faculty"] : staffRoles },
      ...(search && { name: { contains: search, mode: "insensitive" } }) },
    orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true }, ...page(req),
  });
  reply(res, "Staff options", pageData(rows));
}));

router.get("/:workspace/:kind/report", handle(async (req, res, tenantId) => {
  await manage(req);
  const kind = req.params.kind;
  if (kind === "budget") {
    const rows = await prisma.$queryRaw`
      SELECT d.id, d.code, g.payload->>'academicYear' AS "academicYear",
        SUM((g.payload->>'amount')::numeric) FILTER (WHERE g.state IN ('approved','closed')) AS allocated,
        SUM((g.payload->>'spent')::numeric) FILTER (WHERE g.state IN ('approved','closed')) AS spent
      FROM governance_records g JOIN departments d ON d.id=g."departmentId" AND d."tenantId"=g."tenantId"
      WHERE g."tenantId"=${tenantId} AND g.kind='budget' GROUP BY d.id, d.code, g.payload->>'academicYear'
      ORDER BY "academicYear" DESC, d.code
    `;
    return reply(res, "Department budget report", rows);
  }
  if (kind === "accreditation_score") {
    const rows = await prisma.$queryRaw`
      SELECT d.id, d.code, g.payload->>'framework' AS framework, g.payload->>'rubricVersion' AS version,
        g.payload->>'cycle' AS cycle, COUNT(*) FILTER (WHERE g.state='approved')::int AS "approvedCriteria",
        COUNT(*) FILTER (WHERE g.state='submitted')::int AS "pendingCriteria",
        COALESCE(SUM((g.payload->>'possible')::numeric) FILTER (WHERE g.state='approved'), 0) AS possible,
        COALESCE(SUM((g.payload->>'awarded')::numeric) FILTER (WHERE g.state='approved'), 0) AS awarded,
        ROUND(100 * SUM((g.payload->>'awarded')::numeric) FILTER (WHERE g.state='approved') /
          NULLIF(SUM((g.payload->>'possible')::numeric) FILTER (WHERE g.state='approved'), 0), 2)::float AS percentage
      FROM governance_records g JOIN departments d ON d.id=g."departmentId" AND d."tenantId"=g."tenantId"
      WHERE g."tenantId"=${tenantId} AND g.kind='accreditation_score' AND g.state IN ('submitted','approved')
      GROUP BY d.id, d.code, framework, version, cycle ORDER BY framework, version, cycle, d.code
    `;
    return reply(res, "Accreditation self-assessment scores", rows);
  }
  if (kind !== "accreditation") throw fail(404, "Report unavailable");
  const period = reportPeriod(req.query, Prisma.sql`g."createdAt"`);
  const asOf = today();
  const expiryStart = asOf.toISOString().slice(0, 10);
  const expiryEnd = new Date(asOf.getTime() + 30 * 86400000).toISOString().slice(0, 10);
  const rows = await prisma.$queryRaw`
    WITH rows AS (
      SELECT g."departmentId", g.payload->>'framework' AS framework, g.payload->>'criterion' AS criterion,
        g.kind, g.state, g.payload
      FROM governance_records g
      WHERE g."tenantId"=${tenantId} AND ((g.kind='accreditation' ${period})
        OR (g.kind='accreditation_target' AND g.state='active'))
    ), counts AS (
      SELECT d.id, d.code, r.framework, r.criterion,
        COUNT(*) FILTER (WHERE r.kind='accreditation')::int AS evidence,
        COUNT(*) FILTER (WHERE r.state='verified')::int AS verified,
        COUNT(*) FILTER (WHERE r.state='submitted')::int AS pending,
        COUNT(*) FILTER (WHERE r.state='returned')::int AS returned,
        COUNT(*) FILTER (WHERE r.state='verified' AND r.payload->>'expiresOn' < ${expiryStart})::int AS expired,
        COUNT(*) FILTER (WHERE r.state='verified' AND r.payload->>'expiresOn' BETWEEN ${expiryStart} AND ${expiryEnd})::int AS "expiringSoon",
        MAX((r.payload->>'targetCount')::int) FILTER (WHERE r.kind='accreditation_target') AS "targetCount"
      FROM rows r JOIN departments d ON d.id=r."departmentId" AND d."tenantId"=${tenantId}
      GROUP BY d.id, d.code, r.framework, r.criterion
    )
    SELECT counts.*, ROUND(100.0 * verified / NULLIF(evidence, 0), 1)::float AS "verifiedPercent",
      ROUND(100.0 * (verified - expired) / NULLIF("targetCount", 0), 1)::float AS "targetCoverage"
    FROM counts ORDER BY framework, criterion, code
  `;
  reply(res, "Accreditation report", rows);
}));

router.post("/:workspace/:kind", handle(async (req, res, tenantId) => {
  const config = await manage(req);
  const kind = req.params.kind;
  const body = req.body || {};
  const payload = input[kind](body);
  const saved = await serializable(async (tx) => {
    const department = config.department && typeof body.departmentId === "string"
      ? await tx.department.findFirst({ where: { tenantId, id: body.departmentId }, select: { id: true } }) : null;
    if (config.department && !department) throw fail(404, "Department not found");
    const owner = config.owner && typeof body.ownerId === "string" ? await tx.user.findFirst({
      where: { tenantId, id: body.ownerId, status: "active", role: { in: ["appraisal", "faculty_development"].includes(kind) ? ["faculty"] : staffRoles },
        ...(["appraisal", "faculty_development"].includes(kind) && { faculty: { departmentId: department.id } }) }, select: { id: true },
    }) : null;
    if (config.owner && kind !== "meeting" && !owner) throw fail(404, "Eligible employee not found");
    if (["appraisal", "faculty_development"].includes(kind) && owner.id === req.user.id) throw fail(403, "Submit your own faculty records from My College Assignments");
    if (kind === "accreditation_target" && await tx.governanceRecord.findFirst({
      where: { tenantId, kind, departmentId: department.id, state: "active", AND: [
        { payload: { path: ["framework"], equals: payload.framework } },
        { payload: { path: ["criterion"], equals: payload.criterion } },
      ] }, select: { id: true },
    })) throw fail(409, "Retire the current target before setting another for this criterion");
    if (kind === "accreditation_score" && await tx.governanceRecord.findFirst({
      where: { tenantId, kind, departmentId: department.id, state: { in: ["submitted", "approved"] },
        AND: ["framework", "rubricVersion", "cycle", "criterion"].map((key) => ({
          payload: { path: [key], equals: payload[key] },
        })) },
      select: { id: true },
    })) throw fail(409, "This rubric criterion already has a pending or approved score");
    let invitees = [];
    if (kind === "meeting") {
      if (body.attendeeIds != null && !Array.isArray(body.attendeeIds)) throw fail(400, "Choose meeting attendees");
      invitees = [...new Set([...(body.attendeeIds || []), ...(body.ownerId ? [body.ownerId] : [])])];
      if (!invitees.length || invitees.length > 50 || invitees.some((id) => typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id))) {
        throw fail(400, "Choose between one and 50 staff members");
      }
      const total = await tx.user.count({ where: { tenantId, id: { in: invitees }, status: "active", role: { in: staffRoles } } });
      if (total !== invitees.length) throw fail(404, "One or more attendees are unavailable");
    }
    const row = await tx.governanceRecord.create({ data: {
      id: newId(), tenantId, kind, state: config.start, createdById: req.user.id,
      ownerId: owner?.id, departmentId: department?.id, payload,
      title: field(body.title, "record title", 150), details: field(body.details, "record details", 2000),
    } });
    if (invitees.length) await tx.meetingAttendee.createMany({ data: invitees.map((userId) => ({ tenantId, meetingId: row.id, userId })) });
    await record(tx, req, "GovernanceRecord", row.id, `Created ${kind} record`);
    return row;
  });
  reply(res, "Record created", saved, 201);
}));

router.put("/:workspace/:kind/:id/resubmit", handle(async (req, res, tenantId) => {
  await manage(req);
  const { kind, id } = req.params;
  if (!["appraisal", "accreditation", "faculty_development"].includes(kind)) throw fail(404, "This record cannot be resubmitted");
  const body = req.body || {};
  const payload = input[kind](body);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.governanceRecord.updateMany({
      where: { tenantId, kind, id, state: "returned", createdById: req.user.id },
      data: { payload, state: "submitted", details: field(body.details, "revised details", 2000), decisionNote: null },
    });
    if (!count) throw fail(409, "Returned record not found");
    await record(tx, req, "GovernanceRecord", id, `Resubmitted ${kind}`);
  });
  reply(res, "Record resubmitted", {});
}));

router.patch("/:workspace/:kind/:id", handle(async (req, res, tenantId) => {
  const config = await manage(req);
  const { kind, id } = req.params;
  const { state, note, spent } = req.body || {};
  const reason = field(note, "decision note", 1000);
  await serializable(async (tx) => {
    const row = await tx.governanceRecord.findFirst({ where: { tenantId, kind, id } });
    if (!row || !config.transitions[row.state]?.includes(state)) throw fail(409, "This decision is unavailable");
    if (["recruitment", "budget", "appraisal", "accreditation", "faculty_development", "accreditation_score"].includes(kind) &&
      (row.createdById === req.user.id || row.ownerId === req.user.id)) throw fail(403, "An independent reviewer is required");
    const payload = { ...row.payload };
    if (kind === "budget" && state === "closed") {
      const actual = money(spent, "actual spend");
      if (actual.greaterThan(payload.amount)) throw fail(400, "Actual spend exceeds the approved budget");
      payload.spent = actual.toFixed(2);
    }
    await tx.governanceRecord.update({ where: { id }, data: { state, payload, decisionNote: reason } });
    await record(tx, req, "GovernanceRecord", id, `${kind}: ${state}`);
  });
  reply(res, "Decision saved", {});
}));

module.exports = router;
