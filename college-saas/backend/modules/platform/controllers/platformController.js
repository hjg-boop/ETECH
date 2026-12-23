const asyncHandler = require("express-async-handler");
const bcrypt = require("bcryptjs");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { signPlatformToken } = require("../../../middleware/platformAuth");
const { PLANS } = require("../../../config/plans");
const { accessLevel, trialDaysLeft, addMonths } = require("../../../utils/subscription");
const { joinWindows } = require("../../../utils/joinWindows");
const generateToken = require("../../../utils/generateToken");
const { tenantUrl } = require("../../../utils/tenantUrl");

const statuses = new Set(["trialing", "active", "past_due", "canceled", "suspended"]);
const fail = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const shape = (row) => ({ ...row, _id: row.id });
const reply = (res, message, data) => res.json({ success: true, message, data });
const audit = (client, req, tenant, action, detail) => client.platformAudit.create({
  data: {
    id: newId(), admin: req.platformAdmin.email, tenantId: tenant.id, tenantSlug: tenant.slug,
    tenantName: tenant.name, action, detail
  }
});

async function tenantById(client, id) {
  const tenant = await client.tenant.findUnique({ where: { id } });
  if (!tenant) throw fail(404, "Tenant not found");
  return tenant;
}

async function changeTenant(client, current, data) {
  try {
    return await client.tenant.update({ where: { id: current.id, updatedAt: current.updatedAt }, data });
  } catch (error) {
    if (error.code === "P2002") throw fail(409, "That domain is already in use");
    if (error.code === "P2025") throw fail(409, "The college changed. Reload and try again.");
    throw error;
  }
}

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== "string" || typeof password !== "string") throw fail(401, "Invalid credentials");
  const admin = await prisma.platformAdmin.findUnique({ where: { email: email.trim().toLowerCase() } });
  const valid = await bcrypt.compare(password, admin?.password || '$2b$10$H4kfqTazQXg2Ip2JZ1vkUe/BWNiPxSJ9/4chGqnk8WxkhDx3uHTBa');
  if (!admin || admin.disabled || !valid) throw fail(401, "Invalid credentials");
  reply(res, "Authenticator verification required", { mfaRequired: true, setupRequired: !admin.mfaEnabled,
    challenge: require("../../../services/mfa").challenge(admin, true) });
});

const stats = asyncHandler(async (req, res) => {
  const w = joinWindows();
  const [byStatus, byPlan, newThisWeek, newThisMonth] = await prisma.$transaction([
  prisma.tenant.groupBy({ by: ["status"], _count: { _all: true } }),
  prisma.tenant.groupBy({ by: ["plan"], where: { status: "active" }, _count: { _all: true } }),
  prisma.tenant.count({ where: { createdAt: { gte: w.week } } }),
  prisma.tenant.count({ where: { createdAt: { gte: w.month } } })]
  );
  reply(res, "Stats", {
    total: byStatus.reduce((sum, row) => sum + row._count._all, 0), newThisWeek, newThisMonth,
    byStatus: Object.fromEntries(byStatus.map((row) => [row.status, row._count._all])),
    activeByPlan: Object.fromEntries(byPlan.map((row) => [row.plan, row._count._all])),
    mrrInr: byPlan.reduce((sum, row) => sum + (PLANS[row.plan]?.priceInrMonthly || 0) * row._count._all, 0)
  });
});

const listTenants = asyncHandler(async (req, res) => {
  const { status, q } = req.query;
  const page = Math.max(1, Math.min(100000, Math.trunc(Number(req.query.page) || 1)));
  const take = Math.max(1, Math.min(100, Math.trunc(Number(req.query.limit) || 25)));
  const where = {};
  if (statuses.has(status)) where.status = status;
  if (q) {
    const contains = String(q).slice(0, 160).replace(/[\\%_]/g, "\\$&");
    where.OR = ["name", "slug", "ownerEmail"].map((field) => ({ [field]: { contains, mode: "insensitive" } }));
  }
  const [tenants, total] = await prisma.$transaction([
  prisma.tenant.findMany({
    where, skip: (page - 1) * take, take, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { _count: { select: { students: true, faculties: true } } }
  }),
  prisma.tenant.count({ where })]
  );
  reply(res, "Tenants", { total, page, tenants: tenants.map(({ _count, ...row }) => ({
      ...shape(row), accessLevel: accessLevel(row), trialDaysLeft: trialDaysLeft(row),
      usage: { students: _count.students, faculty: _count.faculties }
    })) });
});

const updateTenant = asyncHandler(async (req, res) => {
  const { plan, status, extendTrialDays, limitOverrides, featureOverrides, internalNotes, customDomain } = req.body || {};
  const updated = await prisma.$transaction(async (tx) => {
    const tenant = await tenantById(tx, req.params.id);
    const data = {};
    if (plan !== undefined) {
      if (!Object.hasOwn(PLANS, plan)) throw fail(400, "Unknown plan");
      data.plan = plan;
    }
    if (status !== undefined) {
      if (!statuses.has(status)) throw fail(400, "Unknown status");
      data.status = status;
      data.pastDueSince = status === "past_due" ? tenant.pastDueSince || new Date() : null;
    }
    if (extendTrialDays !== undefined) {
      const days = Number(extendTrialDays);
      if (!Number.isFinite(days) || Math.abs(days) > 365) throw fail(400, "extendTrialDays must be between -365 and 365");
      data.trialEndsAt = new Date(Math.max(Date.now(), tenant.trialEndsAt?.getTime() || 0) + days * 86400000);
    }
    if (limitOverrides !== undefined) {
      data.limitOverrides = {};
      for (const key of ["students", "faculty", "messages"]) {
        if (limitOverrides?.[key] == null) continue;
        const limit = Number(limitOverrides[key]);
        if (!Number.isSafeInteger(limit) || limit < 0) throw fail(400, `Invalid ${key} limit`);
        data.limitOverrides[key] = limit;
      }
    }
    if (Array.isArray(featureOverrides)) data.featureOverrides = featureOverrides.map(String);
    if (internalNotes !== undefined) data.internalNotes = String(internalNotes).slice(0, 2000);
    if (customDomain !== undefined) {
      if (customDomain && (typeof customDomain !== "string" || !/^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(customDomain))) throw fail(400, "Invalid domain");
      data.customDomain = customDomain ? customDomain.toLowerCase() : null;
    }
    const row = await changeTenant(tx, tenant, data);
    for (const key of ["plan", "status"]) {
      if (row[key] !== tenant[key]) await audit(tx, req, row, `${key}:${row[key]}`, { from: tenant[key] });
    }
    return row;
  });
  reply(res, "Tenant updated", shape(updated));
});

const recordPayment = asyncHandler(async (req, res) => {
  const { plan, months, amount, reference } = req.body || {};
  if (!Object.hasOwn(PLANS, plan)) throw fail(400, "Choose a valid plan");
  if (![1, 3, 6, 12].includes(Number(months))) throw fail(400, "Months must be 1, 3, 6 or 12");
  const paid = amount === "" || amount === undefined ? null : Number(amount);
  if (paid !== null && !(paid >= 0 && paid < 1e9)) throw fail(400, "Amount is not valid");
  const row = await prisma.$transaction(async (tx) => {
    const tenant = await tenantById(tx, req.params.id);
    const now = new Date();
    const from = tenant.status === "active" && tenant.currentPeriodEnd > now ? tenant.currentPeriodEnd : now;
    const currentPeriodEnd = addMonths(from, Number(months));
    const updated = await changeTenant(tx, tenant, { plan, status: "active", currentPeriodEnd, pastDueSince: null });
    await audit(tx, req, updated, "payment:recorded", {
      plan, months: Number(months), amount: paid, reference: String(reference || "").slice(0, 200),
      periodEnd: currentPeriodEnd.toISOString(), from: { plan: tenant.plan, status: tenant.status }
    });
    return updated;
  });
  reply(res, `${row.name} is Active on ${PLANS[plan].name} until ${row.currentPeriodEnd.toLocaleDateString("en-IN")}`, shape(row));
});

const impersonate = asyncHandler(async (req, res) => {
  const tenant = await tenantById(prisma, req.params.id);
  if (tenant.status === "suspended") throw fail(409, "This college is suspended. Continue it first.");
  const admin = await prisma.user.findFirst({
    where: { tenantId: tenant.id, role: "admin", status: "active" }, orderBy: { createdAt: "asc" },
    select: { id: true, name: true, role: true, email: true, tokenVersion: true }
  });
  if (!admin) throw fail(404, "This college has no active admin account.");
  await audit(prisma, req, tenant, "support:impersonate", { as: admin.email, minutes: 30 });
  const token = generateToken(admin.id, admin.role, tenant.id, { imp: req.platformAdmin.email, expiresIn: "30m", version: admin.tokenVersion });
  reply(res, `Opening ${tenant.name} as ${admin.name}`, { url: `${tenantUrl(tenant, "/impersonate")}#token=${token}`, expiresInMinutes: 30 });
});

const listAudit = asyncHandler(async (req, res) => {
  const rows = await prisma.platformAudit.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  reply(res, "Audit", { items: rows.map(shape) });
});

const deleteTenant = asyncHandler(async (req, res) => {

  const tenantId = req.params.id;
  if (!/^[a-f0-9]{24}$/i.test(tenantId)) throw fail(404, "Tenant not found");
  const { tenant, removed } = await require("../services/deleteTenant").deleteTenant(
    tenantId, req.body?.confirmSlug, req.platformAdmin.email
  );
  const path = require("node:path");
  const { rm } = require("node:fs/promises");
  const { UPLOAD_DIR } = require("../../../services/fileStorage");
  let localFilesRemoved = true;
  try {
    await rm(path.join(UPLOAD_DIR, tenant.id), { recursive: true, force: true });
  } catch (error) {
    localFilesRemoved = false;
    console.error("Tenant upload cleanup failed:", error.message);
  }
  reply(res, `${tenant.name} was permanently deleted`, { removed, localFilesRemoved });
});

const tenantAudit=asyncHandler(async(req,res)=>{
 const tenant=await tenantById(prisma,req.params.id);
 const rows=await prisma.auditLog.findMany({where:{tenantId:tenant.id},orderBy:{createdAt:"desc"},take:100});
 res.json({success:true,data:rows});
});
module.exports = { login, stats, listTenants, updateTenant, deleteTenant, recordPayment, impersonate, listAudit, tenantAudit };
