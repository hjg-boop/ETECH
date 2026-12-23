const express = require("express");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { staffAccess, staffRoles } = require("../../../middleware/staffAccess");
const { effectiveWorkspaces } = require("../../workforce/services/workspaceGrants");
const { leadershipAccess } = require("../../workforce/services/leadershipAccess");
const { fail, reply, serializable } = require("../services/operations");
const { field, day, instant, today, page, pageData, record } = require("../services/campusWorkflow");

const { balance, prepareLeave } = require("../../workforce/services/leaveBalance");

const router = express.Router();
const ops = (handler) => asyncHandler(async (req, res) => handler(req, res, req.user.tenantId));
const requester = authorize("student", "admin", ...staffRoles);
const reception = staffAccess("receptionist");
const placement = staffAccess("placement_officer");
const maintenance = staffAccess("maintenance_support");
const owner = { select: { name: true, role: true } };
const leavePolicyFields = { select: { name: true, code: true, paid: true } };
const leaveRoutes = ["leadership", "principal", "vice_principal", "hr", "hod_then_principal"];
const staffOnly = authorize(...staffRoles);
const leaveManager = staffAccess("hr_manager");
const newest = [{ createdAt: "desc" }, { id: "desc" }];
const submitters = { leave: staffRoles, grievance: ["student", ...staffRoles], maintenance: ["student", "admin", ...staffRoles] };
router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Campus operations are unavailable in support mode"));
  next();
});

function leaveYear(value) {
  const year = Number(value ?? today().getUTCFullYear());
  if (!Number.isInteger(year) || year < 2000 || year > 2200) throw fail(400, "Choose a calendar year from 2000 to 2200");
  return year;
}

const daysToUnits = (value, label) => {
  if (typeof value !== "number" || !Number.isInteger(value * 2) || value < 0 || value > 366) {
    throw fail(400, `Enter ${label} in half-day increments from zero to 366`);
  }
  return value * 2;
};

router.get("/leave-policies", leaveManager, ops(async (req, res, tenantId) => {
  const year = leaveYear(req.query.year);
  const rows = await prisma.leavePolicy.findMany({ where: { tenantId, year }, orderBy: { name: "asc" } });
  reply(res, "Leave policies", rows);
}));

router.put("/leave-policies", leaveManager, ops(async (req, res, tenantId) => {
  const { code, name, year, allowance, carryLimit, paid, unlimited, excludeWeekends, approvalRoute = "leadership" } = req.body || {};
  if (typeof paid !== "boolean" || typeof unlimited !== "boolean" || typeof excludeWeekends !== "boolean") {
    throw fail(400, "Choose the pay, quota and weekend settings");
  }
  if (!leaveRoutes.includes(approvalRoute)) throw fail(400, "Choose an available leave approval route");
  const key = { tenantId, year: leaveYear(year), code: field(code, "policy code", 30).toUpperCase() };
  if (!/^[A-Z][A-Z0-9_-]*$/.test(key.code)) throw fail(400, "Use letters, digits, hyphens or underscores for the policy code");
  const values = {
    name: field(name, "policy name", 80), paid, unlimited, excludeWeekends, approvalRoute,
    allowanceUnits: unlimited ? 0 : daysToUnits(allowance, "annual allowance"),
    carryLimitUnits: unlimited ? 0 : daysToUnits(carryLimit, "carry-forward cap"),
  };
  const row = await serializable(async (tx) => {
    const where = { tenantId_year_code: key };
    const current = await tx.leavePolicy.findUnique({ where, select: { id: true, _count: { select: { requests: true } } } });
    if (current?._count.requests) throw fail(409, "This policy has request history. Configure the policy for another year or code.");
    // A prior year's allowance feeds carry-forward when a successor policy is in use.
    const successor = await tx.leavePolicy.findUnique({ where: { tenantId_year_code: { ...key, year: key.year + 1 } },
      select: { carryLimitUnits: true, _count: { select: { requests: true } } } });
    if (successor?.carryLimitUnits && successor._count.requests) throw fail(409, "The following year's policy already uses this allowance");
    const saved = await tx.leavePolicy.upsert({ where, create: { id: newId(), ...key, ...values }, update: values });
    await record(tx, req, "LeavePolicy", saved.id, "Saved annual leave policy");
    return saved;
  });
  reply(res, "Leave policy saved", row);
}));

router.get("/leave-balances/mine", staffOnly, ops(async (req, res, tenantId) => {
  const year = leaveYear(req.query.year);
  const rows = await prisma.$transaction(async (tx) => {
    const policies = await tx.leavePolicy.findMany({ where: { tenantId, year }, orderBy: { name: "asc" } });
    const balances = [];
    for (const policy of policies) balances.push({ ...policy, ...await balance(tx, policy, req.user.id) });
    return balances;
  }, { isolationLevel: "RepeatableRead" });
  reply(res, "Leave balances", rows);
}));

router.post("/requests/:id/withdraw", staffOnly, ops(async (req, res, tenantId) => {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.campusCase.updateMany({ where: {
      tenantId, id: req.params.id, requesterId: req.user.id, kind: "leave",
      OR: [{ state: "open" }, { state: "approved", startDate: { gt: today() } }],
    }, data: { state: "withdrawn" } });
    if (!count) throw fail(409, "Only pending or future approved leave can be withdrawn");
    await record(tx, req, "CampusCase", req.params.id, "Withdrew leave request");
  });
  reply(res, "Leave request withdrawn", {});
}));

router.get("/requests/mine", requester, ops(async (req, res, tenantId) => {
  const rows = await prisma.campusCase.findMany({
    where: { tenantId, requesterId: req.user.id }, include: { assignee: { select: { name: true } }, leavePolicy: leavePolicyFields },
    orderBy: newest, ...page(req),
  });
  reply(res, "My requests", pageData(rows));
}));

router.post("/requests", requester, ops(async (req, res, tenantId) => {
  const { kind, title, details, startDate, endDate, leavePolicyId, halfDay } = req.body || {};
  if (!Object.hasOwn(submitters, kind) || !submitters[kind].includes(req.user.role)) throw fail(403, "This request type is unavailable");
  const dates = kind === "leave" ? { startDate: day(startDate, "start date"), endDate: day(endDate, "end date") } : {};
  if (dates.startDate && dates.startDate > dates.endDate) throw fail(400, "End date must be on or after the start date");
  const row = await serializable(async (tx) => {
    if (kind === "leave" && await tx.campusCase.findFirst({ where: {
      tenantId, requesterId: req.user.id, kind, state: { in: ["open", "approved"] },
      startDate: { lte: dates.endDate }, endDate: { gte: dates.startDate },
    }, select: { id: true } })) throw fail(409, "A pending or approved leave request overlaps these dates");
    const leave = kind === "leave" ? await prepareLeave(tx, {
      tenantId, requesterId: req.user.id, policyId: leavePolicyId, halfDay: halfDay === true, ...dates,
    }) : {};
    const policy = leave.leavePolicyId ? await tx.leavePolicy.findFirst({
      where: { tenantId, id: leave.leavePolicyId }, select: { approvalRoute: true },
    }) : null;
    if (policy?.approvalRoute === "hod_then_principal") {
      const employee = await tx.user.findFirst({ where: { tenantId, id: req.user.id },
        select: { role: true, departmentId: true, faculty: { select: { departmentId: true } } } });
      if (employee.role === "hod" || !(employee.faculty?.departmentId || employee.departmentId)) {
        throw fail(400, "Select a leadership leave policy for an HOD or an employee without a department");
      }
    }
    const created = await tx.campusCase.create({ data: {
      id: newId(), tenantId, requesterId: req.user.id, kind,
      title: field(title, "a subject", 120), details: field(details, "request details", 2000), ...dates, ...leave, ...(policy && { leaveRoute: policy.approvalRoute }),
    } });
    await record(tx, req, "CampusCase", created.id, `Submitted ${kind} request`);
    return created;
  });
  reply(res, "Request submitted", row, 201);
}));

async function reviewScope(req) {
  const { kind, workspace } = req.params;
  if (kind !== "leave" && kind !== "grievance") throw fail(404, "Unknown review queue");
  if (workspace === "hr" && kind === "leave") {
    if (req.user.role !== "admin" && (!staffRoles.includes(req.user.role) ||
      !(await effectiveWorkspaces(req.user.tenantId, req.user.id)).has("hr_manager"))) throw fail(403, "HR workspace access is required");
    return { leaveRoute: "hr" };
  }
  if (workspace === "hod" && kind === "leave") {
    if (req.user.role !== "hod") throw fail(403, "Department head access is required");
    const tenantId = req.user.tenantId;
    const faculty = await prisma.faculty.findFirst({ where: { tenantId, userId: req.user.id }, select: { departmentId: true } });
    const departmentId = faculty?.departmentId || req.user.departmentId;
    if (!departmentId) throw fail(403, "A department assignment is required");
    return { leaveRoute: "hod_then_principal", leaveEndorsedAt: null, state: "open",
      requester: { OR: [{ faculty: { departmentId } }, { faculty: null, departmentId }] } };
  }
  const access = await leadershipAccess(req);
  if (!access.includes(kind === "leave" ? "leave_review" : "grievances")) throw fail(403, "This review permission is required");
  if (kind === "grievance") return {};
  return { OR: [{ leaveRoute: { in: ["leadership", workspace] } },
    ...(workspace === "principal" ? [{ leaveRoute: "hod_then_principal", leaveEndorsedAt: { not: null } }] : [])] };
}

const leaveCalendar = ops(async (req, res, tenantId) => {
  const month = req.query.month ?? today().toISOString().slice(0, 7);
  if (typeof month !== "string" || !/^\d{4}-\d{2}$/.test(month)) throw fail(400, "Choose a calendar month");
  const start = day(month + "-01", "calendar month");
  leaveYear(start.getUTCFullYear());
  const next = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  const rows = await prisma.campusCase.findMany({
    where: { tenantId, kind: "leave", state: "approved", startDate: { lt: next }, endDate: { gte: start } },
    select: { id: true, startDate: true, endDate: true, leaveUnits: true, requester: { select: { name: true } } },
    orderBy: [{ startDate: "asc" }, { id: "asc" }], ...page(req),
  });
  reply(res, "Approved leave calendar", pageData(rows));
});

router.get("/leave-calendar", leaveManager, leaveCalendar);
router.get("/leadership/:workspace/leave/calendar", asyncHandler(async (req, res, next) => {
  if (!(await leadershipAccess(req)).includes("leave_review")) throw fail(403, "Leave approval permission is required");
  next();
}), leaveCalendar);

router.get("/leadership/:workspace/:kind", ops(async (req, res, tenantId) => {
  const { kind } = req.params;
  const scope = await reviewScope(req);
  const rows = await prisma.campusCase.findMany({
    where: { tenantId, kind, requesterId: { not: req.user.id }, ...scope },
    include: { requester: owner, leavePolicy: leavePolicyFields }, orderBy: [{ state: "asc" }, ...newest], ...page(req),
  });
  reply(res, "Leadership requests", pageData(rows));
}));

router.patch("/leadership/:workspace/:kind/:id", ops(async (req, res, tenantId) => {
  const { kind } = req.params;
  const scope = await reviewScope(req);
  const { state, response } = req.body || {};
  const endorsement = req.params.workspace === "hod";
  const allowed = endorsement ? ["endorsed", "declined"] : kind === "leave" ? ["approved", "declined"] : ["resolved"];
  if (!allowed.includes(state)) throw fail(400, "Choose a valid decision");
  const note = field(response, "a decision note", 1000, state === "declined" || state === "resolved");
  await serializable(async (tx) => {
    const where = { tenantId, id: req.params.id, kind, state: "open", requesterId: { not: req.user.id }, ...scope };
    const row = await tx.campusCase.findFirst({ where, include: { leavePolicy: true } });
    if (!row) throw fail(409, "This request is unavailable or already decided");
    if (state === "approved" && row.leavePolicy) {
      const { available } = await balance(tx, row.leavePolicy, row.requesterId, row.id);
      if (available !== null && available < row.leaveUnits) throw fail(409, "Insufficient leave balance for approval");
    }
    await tx.campusCase.update({ where: { id: row.id }, data: state === "endorsed"
      ? { leaveEndorsedAt: new Date() } : { state, response: note } });
    if (kind === "leave") await tx.notification.create({ data: {
      id: newId(), tenantId, userId: row.requesterId, type: "leave",
      title: "Leave request updated", message: state === "endorsed" ? "Your request moved to Principal review." : `Your leave request was ${state}.`,
    } });
    await record(tx, req, "CampusCase", req.params.id, `${req.params.workspace} ${state} ${kind}`);
  });
  reply(res, "Decision saved", { state });
}));

router.get("/maintenance", maintenance, ops(async (req, res, tenantId) => {
  const state = req.query.state;
  const where = { tenantId, kind: "maintenance", ...(state === "active" ? { state: { in: ["open", "in_progress"] } } : {}) };
  const rows = await prisma.campusCase.findMany({ where, include: {
    requester: owner, assignee: { select: { name: true } },
  }, orderBy: newest, ...page(req) });
  reply(res, "Support tickets", pageData(rows));
}));

router.patch("/maintenance/:id", maintenance, ops(async (req, res, tenantId) => {
  const { action, priority, response } = req.body || {};
  if (!["claim", "resolve", "prioritize"].includes(action)) throw fail(400, "Choose a valid ticket action");
  if (action === "prioritize" && !["normal", "high", "urgent"].includes(priority)) throw fail(400, "Choose a valid priority");
  const isAdmin = req.user.role === "admin";
  const where = { tenantId, id: req.params.id, kind: "maintenance",
    ...(action === "claim" ? { state: "open", assigneeId: null }
      : action === "resolve" ? { state: "in_progress", ...(!isAdmin && { assigneeId: req.user.id }) }
      : { state: { in: ["open", "in_progress"] } }) };
  const data = action === "claim" ? { assigneeId: req.user.id, state: "in_progress" }
    : action === "resolve" ? { state: "resolved", response: field(response, "resolution notes", 1000) } : { priority };
  await prisma.$transaction(async (tx) => {
    if (!(await tx.campusCase.updateMany({ where, data })).count) throw fail(409, "This ticket is unavailable for that action");
    await record(tx, req, "CampusCase", req.params.id, `Support ticket: ${action}`);
  });
  reply(res, "Ticket updated", {});
}));

router.get("/visitor-students", reception, require("../../people/controllers/studentLookup"));

router.get("/visitors", reception, ops(async (req, res, tenantId) => {
  const search = field(req.query.search, "visitor search", 120, false);
  const rows = await prisma.campusVisit.findMany({
    where: { tenantId, ...(search && { name: { contains: search, mode: "insensitive" } }) },
    orderBy: newest, ...page(req),
  });
  reply(res, "Visitor history", pageData(rows));
}));

router.post("/visitors", reception, ops(async (req, res, tenantId) => {
  const { name, phone, purpose, host, appointmentAt } = req.body || {};
  const data = { id: newId(), tenantId, name: field(name, "visitor name", 120),
    phone: field(phone, "visitor phone", 30, false), purpose: field(purpose, "purpose", 240),
    host: field(host, "host or office", 120), appointmentAt: appointmentAt ? instant(appointmentAt, "appointment time") : null };
  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.campusVisit.create({ data });
    await record(tx, req, "CampusVisit", created.id, "Registered visitor");
    return created;
  });
  reply(res, "Visitor registered", row, 201);
}));

router.patch("/visitors/:id", reception, ops(async (req, res, tenantId) => {
  const action = req.body?.action;
  if (!["check_in", "check_out", "cancel"].includes(action)) throw fail(400, "Choose a valid visit action");
  const stamp = { check_in: "checkedInAt", check_out: "checkedOutAt", cancel: "cancelledAt" }[action];
  await prisma.$transaction(async (tx) => {
    const result = await tx.campusVisit.updateMany({
      where: { tenantId, id: req.params.id, cancelledAt: null, checkedOutAt: null,
        checkedInAt: action === "check_out" ? { not: null } : null },
      data: { [stamp]: new Date() },
    });
    if (!result.count) throw fail(409, "The visit is unavailable for that action");
    await record(tx, req, "CampusVisit", req.params.id, `Visitor ${action}`);
  });
  reply(res, "Visit updated", {});
}));

router.get("/companies", placement, ops(async (req, res, tenantId) => {
  const rows = await prisma.placementCompany.findMany({ where: { tenantId }, orderBy: { name: "asc" }, ...page(req) });
  reply(res, "Companies", pageData(rows));
}));

router.post("/companies", placement, ops(async (req, res, tenantId) => {
  const { name, contactEmail } = req.body || {};
  const email = field(contactEmail, "contact email", 200, false);
  if (email && !/^\S+@\S+\.\S+$/.test(email)) throw fail(400, "Enter a valid contact email");
  const row = await prisma.placementCompany.create({
    data: { id: newId(), tenantId, name: field(name, "company name", 120), contactEmail: email },
  }).catch((error) => { if (error.code === "P2002") throw fail(409, "This company already exists"); throw error; });
  reply(res, "Company registered", row, 201);
}));

router.get("/drives", placement, ops(async (req, res, tenantId) => {
  const rows = await prisma.placementDrive.findMany({ where: { tenantId }, orderBy: newest, ...page(req),
    include: { company: { select: { name: true } }, _count: { select: { applications: true } } },
  });
  reply(res, "Placement drives", pageData(rows));
}));

router.post("/drives", placement, ops(async (req, res, tenantId) => {
  const { companyId, title, kind, details, minYear, deadline } = req.body || {};
  const due = day(deadline, "application deadline");
  if (!["job", "internship"].includes(kind) || !Number.isInteger(minYear) || minYear < 1 || minYear > 5 || due < today()) {
    throw fail(400, "Choose a job or internship, a minimum year from 1 to 5, and a current or future deadline");
  }
  if (typeof companyId !== "string" || !await prisma.placementCompany.findFirst({ where: { tenantId, id: companyId }, select: { id: true } })) {
    throw fail(404, "Company not found");
  }
  const row = await prisma.placementDrive.create({ data: { id: newId(), tenantId, companyId, kind, minYear,
    title: field(title, "a drive title", 120), details: field(details, "drive details", 2000), deadline: due } });
  reply(res, "Drive listed", row, 201);
}));

router.patch("/drives/:id/close", placement, ops(async (req, res, tenantId) => {
  if (!(await prisma.placementDrive.updateMany({ where: { tenantId, id: req.params.id, closedAt: null }, data: { closedAt: new Date() } })).count) {
    throw fail(409, "This drive is already closed or unavailable");
  }
  reply(res, "Drive closed", {});
}));

router.get("/drives/:id/applications", placement, ops(async (req, res, tenantId) => {
  const rows = await prisma.placementApplication.findMany({
    where: { tenantId, driveId: req.params.id }, include: { applicant: {
      select: { name: true, student: { select: { rollNumber: true, year: true, branch: { select: { code: true } } } } },
    } }, orderBy: newest, ...page(req),
  });
  reply(res, "Drive applications", pageData(rows));
}));

router.patch("/applications/:id", placement, ops(async (req, res, tenantId) => {
  const { action, interviewAt } = req.body || {};
  const states = { interview: "interview", select: "selected", reject: "rejected" };
  if (!Object.hasOwn(states, action)) throw fail(400, "Choose a recruitment decision");
  const date = action === "interview" ? instant(interviewAt, "interview time") : null;
  if (date && date <= new Date()) throw fail(400, "Choose a future interview time");
  await prisma.$transaction(async (tx) => {
    const found = await tx.placementApplication.updateMany({ where: { tenantId, id: req.params.id, state: { in: ["applied", "interview"] } },
      data: { state: states[action], ...(date ? { interviewAt: date } : {}) } });
    if (!found.count) throw fail(409, "Application unavailable for that action");
    await record(tx, req, "PlacementApplication", req.params.id, `Placement decision: ${states[action]}`);
  });
  reply(res, "Application updated", {});
}));

router.get("/opportunities", authorize("student"), ops(async (req, res, tenantId) => {
  const { id: applicantId } = req.user;
  const student = await prisma.student.findFirst({ where: { tenantId, userId: applicantId }, select: { year: true, studentStatus: true } });
  if (!student) throw fail(404, "Student profile not found");
  const rows = await prisma.placementDrive.findMany({
    where: { tenantId, OR: [
      ...(student.studentStatus === "active" ? [{ minYear: { lte: student.year }, closedAt: null, deadline: { gte: today() } }] : []),
      { applications: { some: { applicantId } } },
    ] },
    include: { company: { select: { name: true } }, applications: { where: { applicantId },
      select: { id: true, state: true, interviewAt: true, resumeUploadedAt: true, offerUploadedAt: true, offerDecision: true, offerRespondedAt: true, annualPackage: true } } }, orderBy: newest, ...page(req),
  });
  reply(res, "Opportunities and my applications", pageData(rows));
}));

router.post("/opportunities/:id/apply", authorize("student"), ops(async (req, res, tenantId) => {
  const applicantId = req.user.id;
  const row = await serializable(async (tx) => {
    const student = await tx.student.findFirst({ where: { tenantId, userId: applicantId, studentStatus: "active" }, select: { year: true } });
    if (!student) throw fail(403, "Only active students can apply");
    const driveId = req.params.id;
    if (!await tx.placementDrive.findFirst({ where: { tenantId, id: driveId, minYear: { lte: student.year }, closedAt: null, deadline: { gte: today() } },
      select: { id: true } })) throw fail(404, "No eligible open opportunity found");
    const key = { tenantId, driveId, applicantId };
    return tx.placementApplication.upsert({ where: { tenantId_driveId_applicantId: key },
      create: { id: newId(), ...key }, update: {} });
  });
  reply(res, "Application recorded", row, 201);
}));

module.exports = router;
