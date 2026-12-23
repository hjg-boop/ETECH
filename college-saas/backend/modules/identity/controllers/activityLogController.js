const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { tenantOf, reply, shape } = require("../../operations/services/operations");

const getActivityLogs = asyncHandler(async (req, res) => {
  const { module, role, page = 1, limit = 50 } = req.query;
  const pageNum = Math.min(100000, Math.max(1, Math.trunc(Number(page) || 1)));
  const take = Math.min(200, Math.max(1, Math.trunc(Number(limit) || 50)));
  const where = { tenantId: tenantOf(req), ...(module ? { module: String(module) } : {}), ...(role ? { role: String(role) } : {}) };
  const [rows, total] = await prisma.$transaction([
    prisma.auditLog.findMany({ where, skip: (pageNum - 1) * take, take, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
    prisma.auditLog.count({ where }),
  ]);
  const logs = rows.map((row) => ({
    ...shape(row), user: row.userId, method: row.meta?.method, path: row.meta?.path, device: row.meta?.device,
  }));
  reply(res, "Activity logs fetched", { logs, total, page: pageNum, pages: Math.ceil(total / take) });
});

module.exports = { getActivityLogs };
