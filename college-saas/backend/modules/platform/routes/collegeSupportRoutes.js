const express = require("express");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { protect, authorize } = require("../../../middleware/authMiddleware");
const { createLimiter } = require("../../../middleware/rateLimit");
const { record } = require("../../operations/services/campusWorkflow");

const router = express.Router();
const fail = (code, message) => Object.assign(new Error(message), { statusCode: code });
const reply = (res, message, data, status = 200) => res.status(status).json({ success: true, message, data });
const admin = [protect, authorize("admin")];
router.use(...admin, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.impersonatedBy) return next(fail(403, "Platform support is unavailable in support mode"));
  next();
});

router.get("/", asyncHandler(async (req, res) => {
  const tenantId = req.user.tenantId;
  const status = String(req.query.status || "");
  const where = { tenantId, ...( ["open", "waiting_college", "resolved"].includes(status) ? { status } : {}) };
  const tickets = await prisma.platformSupportTicket.findMany({
    where, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], take: 50,
    include: { _count: { select: { messages: true } }, messages: { take: 1, orderBy: { createdAt: "desc" }, select: { body: true, createdAt: true } } },
  });
  reply(res, "Support tickets", tickets);
}));

router.post("/", createLimiter({ windowMs: 60 * 60 * 1000, max: 8, message: "Please wait before opening another support request." }), asyncHandler(async (req, res) => {
  const tenantId = req.user.tenantId;
  const subject = String(req.body?.subject || "").trim();
  const category = String(req.body?.category || "");
  const body = String(req.body?.body || "").trim();
  if (subject.length < 4 || subject.length > 160) throw fail(400, "Subject must be 4 to 160 characters");
  if (!["account", "billing", "technical", "data", "other"].includes(category)) throw fail(400, "Choose a support category");
  if (body.length < 10 || body.length > 4000) throw fail(400, "Message must be 10 to 4,000 characters");
  const created = await prisma.$transaction(async (tx) => {
    const ticket = await tx.platformSupportTicket.create({ data: {
      id: newId(), tenantId, requesterId: req.user.id, subject, category,
      messages: { create: { id: newId(), authorType: "college", authorName: req.user.name, body,
        authorUser: { connect: { tenantId_id: { tenantId, id: req.user.id } } } } },
    }, include: { messages: true } });
    await record(tx, req, "PlatformSupportTicket", ticket.id, "Opened SaaS support ticket");
    return ticket;
  });
  reply(res, "Support request sent", created, 201);
}));

router.get("/:id", asyncHandler(async (req, res) => {
  const ticket = await prisma.platformSupportTicket.findFirst({
    where: { tenantId: req.user.tenantId, id: req.params.id },
    include: { messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
  });
  if (!ticket) throw fail(404, "Support request not found");
  reply(res, "Support request", ticket);
}));

router.post("/:id/messages", asyncHandler(async (req, res) => {
  const body = String(req.body?.body || "").trim();
  if (body.length < 2 || body.length > 4000) throw fail(400, "Reply must be 2 to 4,000 characters");
  const message = await prisma.$transaction(async (tx) => {
    const ticket = await tx.platformSupportTicket.findFirst({ where: { tenantId: req.user.tenantId, id: req.params.id } });
    if (!ticket) throw fail(404, "Support request not found");
    if (ticket.status === "resolved") throw fail(409, "Reopen the request before replying");
    const row = await tx.platformSupportMessage.create({ data: {
      id: newId(), authorType: "college", authorName: req.user.name, body,
      ticket: { connect: { tenantId_id: { tenantId: ticket.tenantId, id: ticket.id } } },
      authorUser: { connect: { tenantId_id: { tenantId: ticket.tenantId, id: req.user.id } } },
    } });
    await tx.platformSupportTicket.update({ where: { id: ticket.id }, data: { status: "open" } });
    await record(tx, req, "PlatformSupportTicket", ticket.id, "Replied to SaaS support ticket");
    return row;
  });
  reply(res, "Reply sent", message, 201);
}));

router.patch("/:id", asyncHandler(async (req, res) => {
  const action = req.body?.action;
  if (!["resolve", "reopen"].includes(action)) throw fail(400, "Choose resolve or reopen");
  const status = action === "resolve" ? "resolved" : "open";
  await prisma.$transaction(async (tx) => {
    const changed = await tx.platformSupportTicket.updateMany({
      where: { tenantId: req.user.tenantId, id: req.params.id, ...(action === "resolve" ? { status: { not: "resolved" } } : { status: "resolved" }) },
      data: { status },
    });
    if (!changed.count) throw fail(409, "Support request is not available for that action");
    await record(tx, req, "PlatformSupportTicket", req.params.id, `College marked SaaS support ticket ${status}`);
  });
  reply(res, `Support request ${status}`, { status });
}));

module.exports = router;
