const asyncHandler = require("express-async-handler");
const prisma = require("../../services/db/prisma");
const { newId } = require("../../services/db/id");
const { storeFile, deleteStoredFile } = require("../../services/fileStorage");
const { fail, tenantOf, reply, shape, text, quantity } = require("../../services/postgres/operations");
const { audit } = require("../../services/postgres/audit");

const categories = new Set(["Notes", "Important Questions", "Previous Papers", "Lab Manuals", "Assignments", "Syllabus"]);
const include = { subject: true, branch: true, uploadedBy: { select: { id: true, name: true, role: true } } };
const format = (row) => ({ ...shape(row), subject: shape(row.subject), branch: shape(row.branch), uploadedBy: shape(row.uploadedBy) });

function input(body, required) {
  const data = {};
  for (const field of ["title", "subject", "branch", "year", "semester", "category"]) {
    if (!required && body[field] === undefined) continue;
    const value = body[field];
    if (field === "category") {
      if (!categories.has(value)) throw fail(400, "Choose a valid category");
      data.category = value;
    } else if (field === "year" || field === "semester") {
      data[field] = quantity(value, field, 1);
    } else {
      data[field === "title" ? field : `${field}Id`] = text(value, field, true);
    }
  }
  if (body.description !== undefined) data.description = text(body.description, "description");
  if (body.unit !== undefined) data.unit = body.unit == null || body.unit === "" ? null : quantity(body.unit, "unit", 1);
  return data;
}

async function validateReferences(tenantId, subjectId, branchId) {
  const subject = await prisma.subject.findFirst({ where: { tenantId, id: subjectId, branchId }, select: { id: true } });
  if (!subject) throw fail(400, "Choose a subject and its branch from this college");
}

function mutationError(error) {
  if (error.code === "P2025") throw fail(404, "Document not found or changed");
  if (error.code === "P2003") throw fail(400, "Invalid document reference");
  throw error;
}

const getDocuments = asyncHandler(async (req, res) => {
  const { search, subject, branch, year, semester, category, unit } = req.query;
  const where = { tenantId: tenantOf(req) };
  if (subject) where.subjectId = String(subject);
  if (branch) where.branchId = String(branch);
  if (category) where.category = String(category);
  for (const [field, value] of Object.entries({ year, semester, unit })) {
    if (value) where[field] = quantity(value, field, 1);
  }
  const contains = String(search || "").trim().slice(0, 200).replace(/[\\%_]/g, "\\$&");
  if (contains) where.OR = ["title", "fileName"].map((field) => ({ [field]: { contains, mode: "insensitive" } }));
  const rows = await prisma.document.findMany({ where, include, orderBy: { createdAt: "desc" } });
  reply(res, "Documents fetched", rows.map(format));
});

const getDocumentById = asyncHandler(async (req, res) => {
  const row = await prisma.document.findUnique({ where: { tenantId: tenantOf(req), id: req.params.id }, include });
  if (!row) throw fail(404, "Document not found");
  reply(res, "Document fetched", format(row));
});

const createDocument = asyncHandler(async (req, res) => {
  if (!req.file) throw fail(400, "A file is required");
  const tenantId = tenantOf(req);
  const data = input(req.body, true);
  await validateReferences(tenantId, data.subjectId, data.branchId);
  const stored = await storeFile(req, {
    buffer: req.file.buffer, originalName: req.file.originalname, mimeType: req.file.mimetype, folder: "documents",
  });
  let row;
  try {
    row = await prisma.document.create({ data: {
      ...data, id: newId(), tenantId, uploadedById: String(req.user._id),
      fileUrl: stored.url, publicId: stored.publicId, resourceType: stored.resourceType,
      fileType: req.file.mimetype, fileName: req.file.originalname, fileSize: req.file.size,
    }, include });
  } catch (error) {
    await deleteStoredFile(stored).catch((cleanup) => console.error("Document upload cleanup failed:", cleanup.message));
    mutationError(error);
  }
  await audit(req, tenantId, { action: `Uploaded document "${row.title}"`, module: "documents" });
  reply(res, "Document uploaded", format(row), 201);
});

async function editable(req, action) {
  const where = { tenantId: tenantOf(req), id: req.params.id };
  const row = await prisma.document.findUnique({ where });
  if (!row) throw fail(404, "Document not found");
  if (req.user.role !== "admin" && row.uploadedById !== String(req.user._id)) throw fail(403, `Not authorized to ${action} this document`);
  return row;
}

const updateDocument = asyncHandler(async (req, res) => {
  const current = await editable(req, "edit");
  const data = input(req.body, false);
  await validateReferences(current.tenantId, data.subjectId || current.subjectId, data.branchId || current.branchId);
  const row = await prisma.document.update({
    where: { id: current.id, tenantId: current.tenantId, updatedAt: current.updatedAt }, data, include,
  }).catch(mutationError);
  reply(res, "Document updated", format(row));
});

const deleteDocument = asyncHandler(async (req, res) => {
  const current = await editable(req, "delete");
  await deleteStoredFile(current);
  await prisma.document.deleteMany({ where: { id: current.id, tenantId: current.tenantId } });
  await audit(req, current.tenantId, { action: `Deleted document "${current.title}"`, module: "documents" });
  reply(res, "Document deleted", {});
});

const trackDownload = asyncHandler(async (req, res) => {
  const row = await prisma.document.update({
    where: { tenantId: tenantOf(req), id: req.params.id },
    data: { downloadCount: { increment: 1 } }, select: { fileUrl: true },
  }).catch(mutationError);
  reply(res, "Download tracked", row);
});

module.exports = { getDocuments, getDocumentById, createDocument, updateDocument, deleteDocument, trackDownload };
