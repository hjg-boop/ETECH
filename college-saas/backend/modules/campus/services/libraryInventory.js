const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { fail, reply, serializable, tenantOf } = require("../../operations/services/operations");
const { field, page, pageData, record } = require("../../operations/services/campusWorkflow");

function scope(req) {
  if (req.impersonatedBy) throw fail(403, "Library inventory is unavailable in support mode");
  return { tenantId: tenantOf(req), bookId: req.params.bookId };
}

function barcode(value) {
  const code = field(value, "barcode", 80).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._/-]*$/.test(code)) throw fail(400, "Use letters, digits, dots, slashes, underscores or hyphens in a barcode");
  return code;
}

const list = asyncHandler(async (req, res) => {
  const where = scope(req);
  const search = field(req.query.search, "barcode search", 80, false);
  const rows = await prisma.libraryCopy.findMany({
    where: { ...where, ...(search && { barcode: { contains: search.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } }) },
    orderBy: [{ barcode: "asc" }, { id: "asc" }], ...page(req),
  });
  res.set("Cache-Control", "private, no-store");
  reply(res, "Library copies", pageData(rows));
});

const register = asyncHandler(async (req, res) => {
  const where = scope(req);
  if (!Array.isArray(req.body?.barcodes) || !req.body.barcodes.length || req.body.barcodes.length > 10000) {
    throw fail(400, "Provide one to 10,000 barcodes");
  }
  const codes = req.body.barcodes.map(barcode);
  if (new Set(codes).size !== codes.length) throw fail(400, "Each barcode can be entered only once");
  try {
    await serializable(async (tx) => {
      const bookWhere = { id: where.bookId, tenantId: where.tenantId };
      const book = await tx.libraryBook.findUnique({ where: bookWhere });
      if (!book) throw fail(404, "Book not found");
      if (!book.trackCopies && (book.availableCopies !== book.totalCopies ||
        await tx.libraryIssue.count({ where: { ...where, status: "issued" } }))) {
        throw fail(409, "Close outstanding loans before registering all copies of this title");
      }
      if (!book.trackCopies && book.totalCopies !== 0 && book.totalCopies !== codes.length) {
        throw fail(400, `Enter the ${book.totalCopies} barcodes for this title’s existing copies`);
      }
      for (let start = 0; start < codes.length; start += 500) {
        await tx.libraryCopy.createMany({ data: codes.slice(start, start + 500).map((code) => ({ ...where, id: newId(), barcode: code })) });
      }
      const increments = book.trackCopies ? codes.length : Math.max(0, codes.length - book.totalCopies);
      await tx.libraryBook.update({ where: bookWhere, data: {
        trackCopies: true, totalCopies: { increment: increments }, availableCopies: { increment: increments },
      } });
      await record(tx, req, "LibraryBook", book.id, `Registered ${codes.length} copy barcodes`);
    });
  } catch (error) {
    if (error.code === "P2002") throw fail(409, "A barcode is already registered in this college");
    throw error;
  }
  reply(res, "Library copies registered", { count: codes.length }, 201);
});

const condition = asyncHandler(async (req, res) => {
  const where = { ...scope(req), id: req.params.copyId };
  const { state } = req.body || {};
  if (!["available", "damaged", "lost"].includes(state)) throw fail(400, "Choose available, damaged or lost");
  const reason = field(req.body.reason, "condition reason", 240);
  await serializable(async (tx) => {
    const copy = await tx.libraryCopy.findFirst({ where });
    if (!copy) throw fail(404, "Copy not found");
    if (copy.state === "issued") throw fail(409, "Finish the open loan to record this copy’s condition");
    if (copy.state === state) throw fail(409, "This copy already has that condition");
    const increment = Number(state === "available") - Number(copy.state === "available");
    await tx.libraryCopy.update({ where, data: { state } });
    if (increment) await tx.libraryBook.update({ where: { id: copy.bookId, tenantId: copy.tenantId }, data: { availableCopies: { increment } } });
    await record(tx, req, "LibraryCopy", copy.id, `Marked library copy ${state}: ${reason}`);
  });
  reply(res, "Library copy updated", {});
});

async function assignCopy(tx, book, rawBarcode) {
  if (!book.trackCopies) {
    if (rawBarcode) throw fail(400, "Register copy barcodes for this title before lending by barcode");
    return null;
  }
  const code = rawBarcode ? barcode(rawBarcode) : null;
  const copy = await tx.libraryCopy.findFirst({
    where: { tenantId: book.tenantId, bookId: book.id, state: "available", ...(code && { barcode: code }) },
    orderBy: [{ barcode: "asc" }, { id: "asc" }], select: { id: true },
  });
  if (!copy) throw fail(409, "The selected copy is unavailable or belongs to another title");
  await tx.libraryCopy.update({ where: { id: copy.id }, data: { state: "issued" } });
  return copy.id;
}

module.exports = { list, register, condition, assignCopy };
