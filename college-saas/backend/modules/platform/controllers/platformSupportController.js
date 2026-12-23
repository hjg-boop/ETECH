const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");

const fail = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const reply = (res, message, data, status = 200) => res.status(status).json({ success: true, message, data });
const ticketInclude = { tenant: { select: { id: true, name: true, slug: true, ownerEmail: true } },
  requester: { select: { id: true, name: true, email: true } }, _count: { select: { messages: true } } };

const list = asyncHandler(async (req, res) => {
  const page = Math.max(1, Math.min(100000, Math.trunc(Number(req.query.page) || 1)));
  const take = Math.max(1, Math.min(100, Math.trunc(Number(req.query.limit) || 25)));
  const state = String(req.query.status || "");
  const where = ["open", "waiting_college", "resolved"].includes(state) ? { status: state } : {};
  const [items, total, counts] = await prisma.$transaction([
    prisma.platformSupportTicket.findMany({ where, include: ticketInclude, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], skip: (page - 1) * take, take }),
    prisma.platformSupportTicket.count({ where }),
    prisma.platformSupportTicket.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  reply(res, "Platform support queue", { items, total, page, counts: Object.fromEntries(counts.map((row) => [row.status, row._count._all])) });
});

const detail = asyncHandler(async (req, res) => {
  const ticket = await prisma.platformSupportTicket.findUnique({
    where: { id: req.params.id }, include: { ...ticketInclude, messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
  });
  if (!ticket) throw fail(404, "Support request not found");
  reply(res, "Support request", ticket);
});

const message = asyncHandler(async (req, res) => {
  const body = String(req.body?.body || "").trim();
  if (body.length < 2 || body.length > 4000) throw fail(400, "Reply must be 2 to 4,000 characters");
  const result = await prisma.$transaction(async (tx) => {
    const ticket = await tx.platformSupportTicket.findUnique({ where: { id: req.params.id }, include: { tenant: { select: { id: true, slug: true, name: true } } } });
    if (!ticket) throw fail(404, "Support request not found");
    if (ticket.status === "resolved") throw fail(409, "Reopen the request before replying");
    const created = await tx.platformSupportMessage.create({ data: {
      id: newId(), authorType: "platform", authorName: req.platformAdmin.name, body,
      ticket: { connect: { tenantId_id: { tenantId: ticket.tenantId, id: ticket.id } } },
      authorPlatformAdmin: { connect: { id: req.platformAdmin.id } },
    } });
    await tx.platformSupportTicket.update({ where: { id: ticket.id }, data: { status: "waiting_college" } });
    const admins = await tx.user.findMany({ where: { tenantId: ticket.tenantId, role: "admin", status: "active" }, select: { id: true } });
    if (admins.length) await tx.notification.createMany({ data: admins.map(({ id }) => ({
      id: newId(), tenantId: ticket.tenantId, userId: id, type: "support",
      title: "Campus Cloud replied to your support request", message: ticket.subject, link: "/admin/platform-support",
    })) });
    await tx.platformAudit.create({ data: {
      id: newId(), admin: req.platformAdmin.email, tenantId: ticket.tenantId, tenantSlug: ticket.tenant.slug,
      tenantName: ticket.tenant.name, action: "support:replied", detail: { ticketId: ticket.id },
    } });
    return created;
  });
  reply(res, "Reply sent to the college", result, 201);
});

const update = asyncHandler(async (req, res) => {
  const action = req.body?.action;
  if (!["resolve", "reopen"].includes(action)) throw fail(400, "Choose resolve or reopen");
  const status = action === "resolve" ? "resolved" : "open";
  await prisma.$transaction(async (tx) => {
    const ticket = await tx.platformSupportTicket.findUnique({ where: { id: req.params.id }, include: { tenant: { select: { slug: true, name: true } } } });
    if (!ticket) throw fail(404, "Support request not found");
    const changed = await tx.platformSupportTicket.updateMany({
      where: { id: ticket.id, ...(action === "resolve" ? { status: { not: "resolved" } } : { status: "resolved" }) }, data: { status },
    });
    if (!changed.count) throw fail(409, "Support request is not available for that action");
    await tx.platformAudit.create({ data: {
      id: newId(), admin: req.platformAdmin.email, tenantId: ticket.tenantId, tenantSlug: ticket.tenant.slug,
      tenantName: ticket.tenant.name, action: `support:${action}`, detail: { ticketId: ticket.id },
    } });
  });
  reply(res, `Support request ${status}`, { status });
});

module.exports = { list, detail, message, update };
