const asyncHandler = require("express-async-handler");
const { randomBytes } = require("node:crypto");
const prisma = require("../../services/db/prisma");
const { isAdminRole } = require("../../utils/roles");
const { liveNotices, visibleNotices, noticeShape } = require("../../services/postgres/noticeQueries");

const author = { select: { id: true, name: true, role: true } };
const include = { department: true, branch: true, createdBy: author };
const scopes = new Set(["college", "department", "branch", "year", "semester"]);
const priorities = new Set(["low", "normal", "high"]);
const tenantOf = (req) => String(req.tenant?._id || "");
const fail = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const respond = (res, message, data, status = 200) => res.status(status).json({ success: true, message, data });

function noticeInput(body) {
  const data = {};
  for (const field of ["title", "description"]) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== "string" || !body[field].trim()) throw fail(400, `${field} is required`);
    data[field] = field === "title" ? body[field].trim() : body[field];
  }
  for (const [field, options] of [["targetScope", scopes], ["priority", priorities]]) {
    if (body[field] === undefined) continue;
    if (!options.has(body[field])) throw fail(400, `Invalid ${field}`);
    data[field] = body[field];
  }
  for (const field of ["department", "branch"]) {
    const value = body[field];
    if (value === undefined) continue;
    if (value && (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value))) throw fail(400, `Invalid ${field}`);
    data[`${field}Id`] = value || null;
  }
  for (const field of ["year", "semester"]) {
    const value = body[field];
    if (value === undefined) continue;
    const number = value == null || value === "" ? null : Number(value);
    if (number !== null && (!Number.isInteger(number) || number < 1 || number > 2147483647)) {
      throw fail(400, `Invalid ${field}`);
    }
    data[field] = number;
  }
  for (const field of ["publishDate", "expiryDate"]) {
    if (body[field] === undefined) continue;
    const date = body[field] ? new Date(body[field]) : null;
    if ((date && Number.isNaN(date.getTime())) || (!date && field === "publishDate")) throw fail(400, `Invalid ${field}`);
    data[field] = date;
  }
  return data;
}

function mutationError(error) {
  if (error.code === "P2003") throw fail(400, "Invalid notice reference for this college");
  if (error.code === "P2025") throw fail(404, "Notice not found");
  throw error;
}

const getNotices = asyncHandler(async (req, res) => {
  const where = await visibleNotices(prisma, tenantOf(req), req.user);
  if (req.query.priority) where.priority = String(req.query.priority);
  const rows = await prisma.notice.findMany({ where, include, orderBy: { createdAt: "desc" } });
  const term = String(req.query.search || "").toLowerCase();
  const matches = term ? rows.filter((row) => [row.title, row.description].some((value) => value.toLowerCase().includes(term))) : rows;
  respond(res, "Notices fetched", matches.map(noticeShape));
});

const getNoticeById = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const scope = ["student", "staff"].includes(req.user.role) ? await visibleNotices(prisma, tenantId, req.user) : { tenantId };
  const row = await prisma.notice.findFirst({ where: { ...scope, id: req.params.id }, include });
  if (!row) throw fail(404, "Notice not found");
  respond(res, "Notice fetched", noticeShape(row));
});

const getPublicNotices = asyncHandler(async (req, res) => {
  const where = { ...liveNotices(tenantOf(req)), targetScope: "college" };
  const rows = await prisma.notice.findMany({ where, include: { createdBy: author }, orderBy: { createdAt: "desc" }, take: 6 });
  respond(res, "Public notices fetched", rows.map(noticeShape));
});

const createNotice = asyncHandler(async (req, res) => {
  const data = noticeInput(req.body);
  if (!data.title || !data.description) throw fail(400, "Title and description are required");
  try {
    const row = await prisma.notice.create({
      data: { ...data, id: randomBytes(12).toString("hex"), tenantId: tenantOf(req), createdById: String(req.user._id) },
      include,
    });
    respond(res, "Notice created", noticeShape(row), 201);
  } catch (error) {
    mutationError(error);
  }
});

async function editableNotice(req, action) {
  const where = { id: req.params.id, tenantId: tenantOf(req) };
  const row = await prisma.notice.findFirst({ where, select: { createdById: true } });
  if (!row) throw fail(404, "Notice not found");
  if (isAdminRole(req.user.role)) return where;
  if (row.createdById !== String(req.user._id)) throw fail(403, `Not authorized to ${action} this notice`);
  return { ...where, createdById: row.createdById };
}

const updateNotice = asyncHandler(async (req, res) => {
  const where = await editableNotice(req, "edit");
  try {
    const row = await prisma.notice.update({ where, data: noticeInput(req.body), include });
    respond(res, "Notice updated", noticeShape(row));
  } catch (error) {
    mutationError(error);
  }
});

const deleteNotice = asyncHandler(async (req, res) => {
  const where = await editableNotice(req, "delete");
  try {
    await prisma.notice.delete({ where });
    respond(res, "Notice deleted", {});
  } catch (error) {
    mutationError(error);
  }
});

module.exports = { getNotices, getNoticeById, createNotice, updateNotice, deleteNotice, getPublicNotices };
