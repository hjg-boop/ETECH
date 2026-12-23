const asyncHandler = require("express-async-handler");
const bcrypt = require("bcryptjs");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { fail, tenantOf, reply, shape, text } = require("../../operations/services/operations");
const { audit } = require("../../data/services/audit");

const select = {
  id: true, name: true, email: true, phone: true, role: true, status: true, lastLoginAt: true,
  emailVerified: true, createdAt: true, updatedAt: true, department: { select: { id: true, name: true } },
};
const format = (row) => ({ ...shape(row), department: shape(row.department) });
const target = (req, role) => ({ tenantId: tenantOf(req), id: req.params.id, role });
const record = (req, role, action) => audit(req, tenantOf(req), { action, module: `${role}-management` });

function mutationError(error, role) {
  if (error.code === "P2025") throw fail(404, `${role} not found`);
  if (error.code === "P2002") throw fail(400, "A user with this email already exists");
  if (error.code === "P2003") throw fail(409, "The department or account is still referenced, or the selected department is invalid");
  throw error;
}

const getByRole = (role) => asyncHandler(async (req, res) => {
  const rows = await prisma.user.findMany({ where: { tenantId: tenantOf(req), role }, select, orderBy: { createdAt: "desc" } });
  reply(res, `${role}s fetched`, rows.map(format));
});

const createByRole = (role) => asyncHandler(async (req, res) => {
  const { name, email, password, phone, department } = req.body;
  if (typeof password !== "string" || password.length < 6 || Buffer.byteLength(password) > 72) {
    throw fail(400, "Password must have at least 6 characters and at most 72 bytes");
  }
  const normalizedEmail = text(email, "email", true).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) throw fail(400, "Enter a valid email");
  const row = await prisma.user.create({ data: {
    id: newId(), tenantId: tenantOf(req), name: text(name, "name", true), email: normalizedEmail,
    password: await bcrypt.hash(password, 12), mustChangePassword: true, phone: text(phone, "phone"), role,
    ...(role === "hod" ? { departmentId: text(department, "department", true) } : {}),
  }, select }).catch((error) => mutationError(error, role));
  await record(req, role, `Created ${role} account "${row.name}"`);
  reply(res, `${role} created`, format(row), 201);
});

const updateByRole = (role) => asyncHandler(async (req, res) => {
  const { name, phone, department } = req.body;
  const data = {};
  if (name !== undefined) data.name = text(name, "name", true);
  if (phone !== undefined) data.phone = text(phone, "phone");
  if (role === "hod" && department !== undefined) data.departmentId = text(department, "department", true);
  const row = await prisma.user.update({ where: target(req, role), data, select }).catch((error) => mutationError(error, role));
  await record(req, role, `Updated ${role} "${row.name}"`);
  reply(res, `${role} updated`, format(row));
});

const setStatusByRole = (role) => asyncHandler(async (req, res) => {
  const status = req.body.status === "active" ? "active" : "inactive";
  const row = await prisma.user.update({ where: target(req, role), data: { status }, select }).catch((error) => mutationError(error, role));
  reply(res, `${role} ${status === "active" ? "activated" : "deactivated"}`, format(row));
});

const deleteByRole = (role) => asyncHandler(async (req, res) => {
  const row = await prisma.user.delete({ where: target(req, role), select: { name: true } }).catch((error) => mutationError(error, role));
  await record(req, role, `Deleted ${role} "${row.name}"`);
  reply(res, `${role} deleted`, {});
});

module.exports = {
  getStaff: getByRole("staff"), createStaff: createByRole("staff"),
  updateStaff: updateByRole("staff"), setStaffStatus: setStatusByRole("staff"),
  getHods: getByRole("hod"), createHod: createByRole("hod"), updateHod: updateByRole("hod"),
  setHodStatus: setStatusByRole("hod"), deleteHod: deleteByRole("hod"),
  getAccountants: getByRole("accountant"), createAccountant: createByRole("accountant"), updateAccountant: updateByRole("accountant"),
  setAccountantStatus: setStatusByRole("accountant"), deleteAccountant: deleteByRole("accountant"),
};
