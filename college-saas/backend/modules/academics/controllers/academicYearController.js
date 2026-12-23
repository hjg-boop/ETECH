const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { fail, tenantOf, reply, shape, serializable, text } = require("../../operations/services/operations");

function parseDate(value) {
  if (!value) return null;
  if (typeof value !== "string") throw fail(400, "Invalid academic year date");
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw fail(400, "Invalid academic year date");
  return date;
}

const getAcademicYears = asyncHandler(async (req, res) => {
  const rows = await prisma.academicYear.findMany({ where: { tenantId: tenantOf(req) }, orderBy: { label: "desc" } });
  reply(res, "Academic years fetched", rows.map(shape));
});

const createAcademicYear = asyncHandler(async (req, res) => {
  const { label, startDate, endDate } = req.body;
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (start && end && start > end) throw fail(400, "The end date must be on or after the start date");
  try {
    const row = await prisma.academicYear.create({ data: {
      tenantId: tenantOf(req), id: newId(), label: text(label, "label", true), startDate: start, endDate: end,
    } });
    reply(res, "Academic year created", shape(row), 201);
  } catch (error) {
    if (error.code === "P2002") throw fail(409, "That academic year already exists");
    throw error;
  }
});

const setCurrent = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const row = await serializable(async (tx) => {
    const where = { tenantId, id: req.params.id };
    if (!(await tx.academicYear.findUnique({ where, select: { id: true } }))) throw fail(404, "Academic year not found");
    await tx.academicYear.updateMany({ where: { tenantId, isCurrent: true }, data: { isCurrent: false } });
    return tx.academicYear.update({ where, data: { isCurrent: true } });
  }).catch((error) => {
    if (error.code === "P2002" || error.code === "P2025") throw fail(409, "The academic years changed. Reload and try again.");
    throw error;
  });
  reply(res, "Current academic year updated", shape(row));
});

const deleteAcademicYear = asyncHandler(async (req, res) => {
  const removed = await prisma.academicYear.deleteMany({ where: { tenantId: tenantOf(req), id: req.params.id } });
  if (!removed.count) throw fail(404, "Academic year not found");
  reply(res, "Academic year deleted", {});
});

module.exports = { getAcademicYears, createAcademicYear, setCurrent, deleteAcademicYear };
