const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { tenantOf, shape, reply } = require("../../operations/services/operations");
const recipient = (req) => ({ tenantId: tenantOf(req), userId: String(req.user._id) });

const getMyNotifications = asyncHandler(async (req, res) => {
  const where = { ...recipient(req), ...(["employment", "employment_reminder", "leave", "accreditation"].includes(req.query.type) && { type: req.query.type }) };
  const [notifications, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({ where, orderBy: req.query.type ? [{ read: "asc" }, { createdAt: "desc" }] : { createdAt: "desc" }, take: 50 }),
    prisma.notification.count({ where: { ...where, read: false } }),
  ]);
  reply(res, "Notifications fetched", { notifications: notifications.map(shape), unreadCount });
});

const markAsRead = asyncHandler(async (req, res) => {
  await prisma.notification.updateMany({ where: { ...recipient(req), id: req.params.id }, data: { read: true } });
  reply(res, "Marked as read", {});
});

const markAllAsRead = asyncHandler(async (req, res) => {
  await prisma.notification.updateMany({ where: { ...recipient(req), read: false }, data: { read: true } });
  reply(res, "All marked as read", {});
});

module.exports = { getMyNotifications, markAsRead, markAllAsRead };
