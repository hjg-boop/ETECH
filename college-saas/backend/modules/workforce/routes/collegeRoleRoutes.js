const express = require("express");
const asyncHandler = require("express-async-handler");
const { StaffWorkspace } = require("@prisma/client");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { staffRoles } = require("../../../middleware/staffAccess");
const { workspaces: leadership, permissions } = require("../services/leadershipAccess");
const { fail, reply, serializable } = require("../../operations/services/operations");
const { field, page, pageData, record } = require("../../operations/services/campusWorkflow");

const router = express.Router();
const handle = (fn) => asyncHandler(async (req, res) => fn(req, res, req.user.tenantId));
router.use(protect, authorize("admin"), (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Role administration is unavailable in support mode"));
  next();
});

const available = Object.values(StaffWorkspace);
const catalog = available.map((key) => ({ key, permissions: leadership.includes(key) ? permissions : [] }));
const uniqueName = (error) => {
  if (error.code === "P2002") throw fail(409, "A role with this name already exists");
  throw error;
};

function input(body) {
  const name = field(body?.name, "role name", 100);
  if (!Array.isArray(body.workspaces) || body.workspaces.length > available.length) throw fail(400, "Choose valid workspaces");
  const set = new Set();
  const workspaces = body.workspaces.map((item) => {
    const { workspace, permissions: selected } = item || {};
    const options = catalog.find(({ key }) => key === workspace);
    if (!options || set.has(workspace) || !Array.isArray(selected) || selected.some((permission) => !options.permissions.includes(permission))) {
      throw fail(400, "Choose valid workspace permissions");
    }
    set.add(workspace);
    return { workspace, permissions: [...new Set(selected)] };
  });
  return { name, workspaces };
}

router.get("/", handle(async (req, res, tenantId) => {
  const rows = await prisma.collegeRole.findMany({ where: { tenantId }, orderBy: [{ name: "asc" }, { id: "asc" }],
    include: { _count: { select: { members: true } } }, ...page(req) });
  reply(res, "College roles", { ...pageData(rows), catalog });
}));

router.post("/", handle(async (req, res, tenantId) => {
  const values = input(req.body);
  const saved = await prisma.$transaction(async (tx) => {
    const row = await tx.collegeRole.create({ data: { ...values, id: newId(), tenantId } });
    await record(tx, req, "CollegeRole", row.id, "Created custom role");
    return row;
  }).catch(uniqueName);
  reply(res, "Role created", saved, 201);
}));

router.put("/:id", handle(async (req, res, tenantId) => {
  const values = input(req.body);
  const id = req.params.id;
  await prisma.$transaction(async (tx) => {
    if (!(await tx.collegeRole.updateMany({ where: { tenantId, id }, data: values })).count) throw fail(404, "Role not found");
    await record(tx, req, "CollegeRole", id, "Updated custom role permissions");
  }).catch(uniqueName);
  reply(res, "Role updated", {});
}));

router.get("/:id/members", handle(async (req, res, tenantId) => {
  const roleId = req.params.id;
  const search = field(req.query.search, "staff search", 120, false);
  const rows = await prisma.user.findMany({
    where: { tenantId, role: { in: staffRoles }, ...(search && {
      OR: [{ name: { contains: search, mode: "insensitive" } }, { email: { contains: search, mode: "insensitive" } }],
    }) },
    select: { id: true, name: true, email: true, status: true, customRoles: { where: { roleId }, select: { roleId: true } } },
    orderBy: [{ name: "asc" }, { id: "asc" }], ...page(req),
  });
  reply(res, "Role members", pageData(rows.map(({ customRoles, ...row }) => ({ ...row, member: !!customRoles.length }))));
}));

router.put("/:id/members/:userId", handle(async (req, res, tenantId) => {
  const { id: roleId, userId } = req.params;
  const { enabled } = req.body || {};
  if (typeof enabled !== "boolean") throw fail(400, "Choose whether the role is assigned");
  await serializable(async (tx) => {
    const role = await tx.collegeRole.findFirst({ where: { tenantId, id: roleId }, select: { name: true } });
    if (!role) throw fail(404, "Role not found");
    const user = await tx.user.findFirst({ where: { tenantId, id: userId, role: { in: staffRoles } }, select: { status: true } });
    if (!user || (enabled && user.status !== "active")) throw fail(404, "Eligible staff account not found");
    const key = { tenantId, roleId, userId };
    const result = enabled
      ? await tx.collegeRoleMember.createMany({ data: key, skipDuplicates: true })
      : await tx.collegeRoleMember.deleteMany({ where: key });
    if (result.count) await record(tx, req, "User", userId, `${enabled ? "Assigned" : "Revoked"} role ${role.name}`);
  });
  reply(res, enabled ? "Role assigned" : "Role revoked", {});
}));

module.exports = router;
