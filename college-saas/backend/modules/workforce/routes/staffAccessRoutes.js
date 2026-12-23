const express = require("express");
const asyncHandler = require("express-async-handler");
const { StaffWorkspace } = require("@prisma/client");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { effectiveWorkspaces } = require("../services/workspaceGrants");
const { staffRoles } = require("../../../middleware/staffAccess");
const { workspaces, permissions } = require("../services/leadershipAccess");
const { fail, reply, serializable } = require("../../operations/services/operations");

const router = express.Router();
router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Staff access is unavailable in support mode"));
  next();
});

router.get("/mine", authorize(...staffRoles), asyncHandler(async (req, res) => {
  const grants = await effectiveWorkspaces(req.user.tenantId, req.user.id);
  reply(res, "Assigned workspaces", [...grants.keys()]);
}));

router.use(authorize("admin"));
const { singleSpreadsheetUpload } = require("../../../middleware/uploadMiddleware");
const staffBulk = require("../services/staffBulk");
router.get("/staff/template/:format", staffBulk.template);
router.post("/staff/bulk/:action", singleSpreadsheetUpload("file"), staffBulk.bulk);
router.get("/faculty/template/:format", staffBulk.facultyTemplate);
router.post("/faculty/bulk/:action", singleSpreadsheetUpload("file"), staffBulk.facultyBulk);


const staffFields = { id: true, name: true, email: true, role: true, status: true,
  department: { select: { name: true } }, faculty: { select: { employeeId: true, designation: true, department: { select: { name: true } } } } };
const staffOrder = [{ name: "asc" }, { id: "asc" }];

function directoryFilter(req) {
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 120) : "";
  const type = req.query.type ?? "all";
  const status = req.query.status ?? "all";
  const types = { all: staffRoles, teaching: ["faculty", "hod"], non_teaching: ["staff", "accountant"] };
  if (!Object.hasOwn(types, type) || !["all", "active", "inactive"].includes(status)) throw fail(400, "Choose a valid staff filter");
  const contains = { contains: search.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" };
  return {
    tenantId: req.user.tenantId,
    role: { in: types[type] },
    ...(status !== "all" && { status }),
    ...(search && { OR: [
      { name: contains }, { email: contains }, { department: { name: contains } }, { department: { code: contains } },
      { faculty: { employeeId: contains } }, { faculty: { department: { name: contains } } },
      { faculty: { department: { code: contains } } },
    ] }),
  };
}

router.get("/staff", asyncHandler(async (req, res) => {
  const offset = Number(req.query.offset ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 2147483600) throw fail(400, "Invalid staff list offset");
  const rows = await prisma.user.findMany({
    where: directoryFilter(req), orderBy: staffOrder, skip: offset, take: 26,
    select: { ...staffFields, workspaceGrants: { select: { workspace: true, permissions: true } } },
  });
  reply(res, "Staff accounts", { staff: rows.slice(0, 25), hasMore: rows.length > 25 });
}));

router.get("/staff/export", asyncHandler(async (req, res) => {
  const rows = await prisma.user.findMany({ where: directoryFilter(req), orderBy: staffOrder, select: staffFields, take: 10001 });
  if (rows.length > 10000) throw fail(400, "Narrow the filters to export at most 10,000 accounts");
  const csvCell = (input) => {
    const value = String(input ?? "");
    const safe = /^\s*[=+@-]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const data = [["Name", "Email", "Role", "Account status", "Department", "Employee ID", "Designation"],
    ...rows.map((row) => [row.name, row.email, row.role, row.status, row.faculty?.department?.name || row.department?.name,
      row.faculty?.employeeId, row.faculty?.designation])];
  res.attachment("staff-directory.csv").type("text/csv").send(data.map((row) => row.map(csvCell).join(",")).join("\r\n"));
}));

router.patch("/staff/status", asyncHandler(async (req, res) => {
  const { accounts, status } = req.body || {};
  if (!["active", "inactive"].includes(status) || !Array.isArray(accounts) || accounts.length < 1 || accounts.length > 25 ||
    accounts.some((row) => typeof row?.id !== "string" || !/^[a-f0-9]{24}$/.test(row.id) || !["active", "inactive"].includes(row.status)) ||
    new Set(accounts.map((row) => row.id)).size !== accounts.length) throw fail(400, "Select up to 25 staff accounts and an account status");
  const { tenantId, id: userId, name: userName, role } = req.user;
  const changed = await serializable(async (tx) => {
    const rows = await tx.user.findMany({
      where: { tenantId, role: { in: staffRoles }, OR: accounts.map(({ id, status }) => ({ id, status })) },
      select: { id: true, status: true },
    });
    if (rows.length !== accounts.length) throw fail(409, "A selected account changed or is outside this college");
    const ids = rows.filter((row) => row.status !== status).map((row) => row.id);
    if (!ids.length) return 0;
    await tx.user.updateMany({ where: { tenantId, id: { in: ids } }, data: { status } });
    await tx.auditLog.createMany({ data: ids.map((id) => ({
      id: newId(), tenantId, userId, userName, role, action: `Bulk set staff account to ${status}`,
      module: "staff_access", entityType: "User", entityId: id,
    })) });
    return ids.length;
  });
  reply(res, "Account status updated", { changed });
}));

router.put("/staff/:userId/:workspace", asyncHandler(async (req, res) => {
  const { userId, workspace } = req.params;
  const { enabled } = req.body || {};
  if (!Object.values(StaffWorkspace).includes(workspace) || typeof enabled !== "boolean") {
    throw fail(400, "Choose a workspace and specify whether it is enabled");
  }
  const { tenantId, id, name, role } = req.user;
  await serializable(async (tx) => {
    const employee = await tx.user.findFirst({
      where: { tenantId, id: userId, role: { in: staffRoles } },
      select: { status: true },
    });
    if (!employee) throw fail(404, "Staff account not found");
    if (enabled && employee.status !== "active") throw fail(409, "Activate this staff account before granting access");
    const grant = { tenantId, userId, workspace };
    const result = enabled
      ? await tx.staffWorkspaceGrant.createMany({ data: grant, skipDuplicates: true })
      : await tx.staffWorkspaceGrant.deleteMany({ where: grant });
    if (result.count) await tx.auditLog.create({ data: {
      id: newId(), tenantId, userId: id, userName: name, role,
      action: (enabled ? "Granted " : "Revoked ") + workspace,
      module: "staff_access", entityType: "User", entityId: userId,
    } });
  });
  reply(res, "Workspace access saved", { userId, workspace, enabled });
}));

router.put("/staff/:userId/:workspace/permissions/:permission", asyncHandler(async (req, res) => {
  const { userId, workspace, permission } = req.params;
  const { enabled } = req.body || {};
  if (!workspaces.includes(workspace) || !permissions.includes(permission) || typeof enabled !== "boolean") {
    throw fail(400, "Choose a valid leadership permission");
  }
  const { tenantId, id, name, role } = req.user;
  const where = { tenantId_userId_workspace: { tenantId, userId, workspace } };
  const allowed = await serializable(async (tx) => {
    const grant = await tx.staffWorkspaceGrant.findUnique({ where, select: { permissions: true, user: { select: { role: true, status: true } } } });
    if (!grant || !staffRoles.includes(grant.user.role)) throw fail(404, "Assign the leadership workspace first");
    if (enabled && grant.user.status !== "active") throw fail(409, "Activate this staff account before granting access");
    if (grant.permissions.includes(permission) === enabled) return grant.permissions;
    const next = enabled ? [...grant.permissions, permission] : grant.permissions.filter((item) => item !== permission);
    await tx.staffWorkspaceGrant.update({ where, data: { permissions: next } });
    await tx.auditLog.create({ data: {
      id: newId(), tenantId, userId: id, userName: name, role,
      action: (enabled ? "Granted " : "Revoked ") + workspace + "/" + permission,
      module: "staff_access", entityType: "User", entityId: userId,
    } });
    return next;
  });
  reply(res, "Leadership permissions saved", allowed);
}));

module.exports = router;
