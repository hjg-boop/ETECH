const express = require("express");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect } = require("../../../middleware/authMiddleware");
const { staffRoles } = require("../../../middleware/staffAccess");
const { effectiveWorkspaces } = require("../services/workspaceGrants");
const { fail, reply, serializable } = require("../../operations/services/operations");

const router = express.Router();
const workspaceApprovers = new Set([
  "principal", "vice_principal", "hr_manager", "examination_cell", "placement_officer",
  "admission_officer", "hostel_warden", "transport_manager", "librarian", "receptionist",
  "maintenance_support", "website_manager",
]);
const approverRoles = new Set(["admin", ...staffRoles, ...workspaceApprovers]);
const statuses = new Set(["pending", "approved", "rejected", "changes_requested"]);
const text = (value, label, max, required = true) => {
  if (typeof value !== "string") throw fail(400, `${label} must be text`);
  const trimmed = value.trim();
  if ((!trimmed && required) || trimmed.length > max) throw fail(400, `Enter ${label} in ${required ? "1" : "0"} to ${max} characters`);
  return trimmed;
};
const adminOnly = (req) => {
  if (req.user.role !== "admin") throw fail(403, "College administrator access is required");
};
const normalizeSteps = (steps) => {
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > 8) throw fail(400, "Add between 1 and 8 approval steps");
  return steps.map((step, index) => {
    const role = String(step?.role || "");
    if (!approverRoles.has(role)) throw fail(400, `Choose a valid approver for step ${index + 1}`);
    return { title: text(step?.title || `Step ${index + 1}`, `step ${index + 1} name`, 80), role };
  });
};
async function notifyRole(tx, tenantId, role, title, message) {
  const where = workspaceApprovers.has(role)
    ? { workspaceGrants: { some: { workspace: role } } }
    : { role };
  const users = await tx.user.findMany({ where: { tenantId, status: "active", ...where }, select: { id: true } });
  if (users.length) await tx.notification.createMany({ data: users.map(({ id }) => ({
    id: newId(), tenantId, userId: id, title, message, type: "approval", link: "/approvals",
  })) });
}

router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Approval workflows are unavailable in support mode"));
  next();
});

router.get("/workflows", asyncHandler(async (req, res) => {
  adminOnly(req);
  const rows = await prisma.approvalWorkflow.findMany({ where: { tenantId: req.user.tenantId },
    orderBy: [{ name: "asc" }, { id: "asc" }], include: { _count: { select: { cases: true } } } });
  reply(res, "Approval workflows", rows);
}));

router.get("/workflows/active", asyncHandler(async (req, res) => {
  const rows = await prisma.approvalWorkflow.findMany({ where: { tenantId: req.user.tenantId, active: true },
    select: { id: true, key: true, name: true, description: true, steps: true }, orderBy: { name: "asc" } });
  reply(res, "Active approval workflows", rows);
}));

router.post("/workflows", asyncHandler(async (req, res) => {
  adminOnly(req);
  const { key, name, description = "", steps } = req.body || {};
  const routeKey = text(key, "workflow key", 48).toLowerCase().replace(/\s+/g, "-");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(routeKey)) throw fail(400, "Use letters, numbers and hyphens for the workflow key");
  const normalized = normalizeSteps(steps);
  const tenantId = req.user.tenantId;
  const values = { name: text(name, "workflow name", 100), description: text(description, "description", 500, false), steps: normalized, active: true };
  const row = await serializable(async (tx) => {
    const saved = await tx.approvalWorkflow.create({ data: { id: newId(), tenantId, key: routeKey, ...values } });
    await tx.auditLog.create({ data: { id: newId(), tenantId, userId: req.user.id, userName: req.user.name,
      role: req.user.role, action: `Created approval workflow ${saved.name}`, module: "approvals", entityType: "ApprovalWorkflow", entityId: saved.id } });
    return saved;
  }).catch((error) => { if (error.code === "P2002") throw fail(409, "A workflow already uses that key"); throw error; });
  reply(res, "Approval workflow created", row, 201);
}));

router.put("/workflows/:id", asyncHandler(async (req, res) => {
  adminOnly(req);
  const { name, description = "", steps, active } = req.body || {};
  if (typeof active !== "boolean") throw fail(400, "Choose whether the workflow is active");
  const normalized = normalizeSteps(steps);
  const tenantId = req.user.tenantId;
  const row = await serializable(async (tx) => {
    const current = await tx.approvalWorkflow.findFirst({ where: { tenantId, id: req.params.id } });
    if (!current) throw fail(404, "Approval workflow not found");
    const saved = await tx.approvalWorkflow.update({ where: { tenantId_id: { tenantId, id: current.id } }, data: {
      name: text(name, "workflow name", 100), description: text(description, "description", 500, false), steps: normalized, active,
    } });
    await tx.auditLog.create({ data: { id: newId(), tenantId, userId: req.user.id, userName: req.user.name,
      role: req.user.role, action: `Updated approval workflow ${saved.name}`, module: "approvals", entityType: "ApprovalWorkflow", entityId: saved.id } });
    return saved;
  });
  reply(res, "Approval workflow saved", row);
}));

router.post("/requests", asyncHandler(async (req, res) => {
  const { workflowId, title, description } = req.body || {};
  const tenantId = req.user.tenantId;
  const workflow = await prisma.approvalWorkflow.findFirst({ where: { tenantId, id: workflowId, active: true } });
  if (!workflow) throw fail(404, "Active approval workflow not found");
  const row = await serializable(async (tx) => {
    const created = await tx.approvalCase.create({ data: { id: newId(), tenantId, workflowId: workflow.id,
      requesterId: req.user.id, title: text(title, "request title", 160), description: text(description, "request details", 4000),
      stepsSnapshot: workflow.steps }, include: { workflow: { select: { name: true } } } });
    await notifyRole(tx, tenantId, workflow.steps[0].role, `Approval requested: ${workflow.name}`, created.title);
    await tx.auditLog.create({ data: { id: newId(), tenantId, userId: req.user.id, userName: req.user.name,
      role: req.user.role, action: `Submitted ${workflow.name} request`, module: "approvals", entityType: "ApprovalCase", entityId: created.id } });
    return created;
  });
  reply(res, "Approval request submitted", row, 201);
}));

router.get("/requests/mine", asyncHandler(async (req, res) => {
  const rows = await prisma.approvalCase.findMany({ where: { tenantId: req.user.tenantId, requesterId: req.user.id },
    include: { workflow: { select: { name: true } }, decisions: { orderBy: { createdAt: "asc" }, include: { reviewer: { select: { name: true, role: true } } } } },
    orderBy: [{ submittedAt: "desc" }, { id: "desc" }], take: 100 });
  reply(res, "Your approval requests", rows);
}));

async function canApprove(req, role) {
  if (role === "admin") return req.user.role === "admin";
  if (role === req.user.role) return true;
  if (!workspaceApprovers.has(role) || !staffRoles.includes(req.user.role)) return false;
  return (await effectiveWorkspaces(req.user.tenantId, req.user.id)).has(role);
}

router.get("/requests/inbox", asyncHandler(async (req, res) => {
  const tenantId = req.user.tenantId;
  const candidates = await prisma.approvalCase.findMany({ where: { tenantId, status: "pending" },
    include: { workflow: { select: { name: true } }, requester: { select: { name: true, role: true } },
      decisions: { orderBy: { createdAt: "asc" }, include: { reviewer: { select: { name: true } } } } },
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }], take: 500 });
  const applicable = [];
  for (const row of candidates) {
    const step = row.stepsSnapshot?.[row.currentStep];
    if (step && await canApprove(req, step.role)) applicable.push({ ...row, currentApprovalStep: step });
  }
  reply(res, "Approval inbox", applicable.slice(0, 100));
}));

router.post("/requests/:id/decision", asyncHandler(async (req, res) => {
  const { action, note = "" } = req.body || {};
  if (!["approve", "reject", "request_changes"].includes(action)) throw fail(400, "Choose approve, reject or request changes");
  const message = text(note, "decision note", 1000, false);
  const tenantId = req.user.tenantId;
  const result = await serializable(async (tx) => {
    const row = await tx.approvalCase.findFirst({ where: { tenantId, id: req.params.id, status: "pending" } });
    if (!row) throw fail(404, "Pending approval request not found");
    const step = row.stepsSnapshot?.[row.currentStep];
    if (!step || !await canApprove(req, step.role)) throw fail(403, "This approval step is assigned to another role");
    if (action !== "approve" && !message) throw fail(400, "Add a note when returning or declining a request");
    const final = action !== "approve" || row.currentStep === row.stepsSnapshot.length - 1;
    const status = action === "reject" ? "rejected" : action === "request_changes" ? "changes_requested" : final ? "approved" : "pending";
    const updated = await tx.approvalCase.updateMany({ where: { tenantId, id: row.id, status: "pending", currentStep: row.currentStep },
      data: { currentStep: action === "approve" && !final ? row.currentStep + 1 : row.currentStep, status,
        ...(status !== "pending" && { completedAt: new Date() }) } });
    if (!updated.count) throw fail(409, "Another reviewer already acted. Refresh the inbox.");
    await tx.approvalDecision.create({ data: { id: newId(), tenantId, caseId: row.id, reviewerId: req.user.id,
      stepIndex: row.currentStep, action, note: message } });
    if (status === "pending") {
      await notifyRole(tx, tenantId, row.stepsSnapshot[row.currentStep + 1].role, `Approval required: ${row.title}`, row.workflowId);
    } else {
      await tx.notification.create({ data: { id: newId(), tenantId, userId: row.requesterId,
        title: `Request ${status.replaceAll("_", " ")}`, message: row.title, type: "approval", link: "/approvals" } });
    }
    await tx.auditLog.create({ data: { id: newId(), tenantId, userId: req.user.id, userName: req.user.name,
      role: req.user.role, action: `${action === "approve" ? "Approved" : action === "reject" ? "Declined" : "Requested changes on"} approval request`,
      module: "approvals", entityType: "ApprovalCase", entityId: row.id } });
    return { id: row.id, status, nextStep: status === "pending" ? row.currentStep + 1 : null };
  });
  reply(res, "Approval decision saved", result);
}));

module.exports = router;
