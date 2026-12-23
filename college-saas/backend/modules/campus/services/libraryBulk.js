const { sendTemplate, readRows } = require("../../data/services/spreadsheetImport");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { fail, reply, tenantOf, serializable } = require("../../operations/services/operations");
const { record } = require("../../operations/services/campusWorkflow");

const columns = ["BookTitle", "Author", "ISBN", "Category", "ShelfLocation", "TotalCopies"];
const rowLimit = 500;
const keyText = (value) => value?.trim().toLowerCase() || "";
const isbnKey = (value) => keyText(value).replace(/[ -]/g, "");
const titleKey = (title, author) => JSON.stringify([keyText(title), keyText(author)]);

const template = asyncHandler(async (req, res) => {
  sendTemplate(res, req.params.format, columns, "library-book-import", "Books");
});

async function validate(db, tenantId, rows) {
  const existing = await db.libraryBook.findMany({ where: { tenantId }, select: { title: true, author: true, isbn: true } });
  const isbnSeen = new Set(existing.map(({ isbn }) => isbnKey(isbn)).filter(Boolean));
  const nameSeen = new Set(existing.map(({ title, author }) => titleKey(title, author)));
  return rows.map(({ cells, line }) => {
    const [title, author, isbn, category, shelfLocation, copies] = cells.map((value) => String(value ?? "").trim());
    const totalCopies = Number(copies);
    const normalizedIsbn = isbnKey(isbn);
    const name = titleKey(title, author);
    let error = "";
    if (!title || title.length > 180) error = "Book title must have 1 to 180 characters.";
    else if ([author, category, shelfLocation].some((value) => value.length > 120)) error = "Author, category and shelf location must each have at most 120 characters.";
    else if (isbn && !/^(\d{9}[\dx]|\d{13})$/.test(normalizedIsbn)) error = "Enter a valid ISBN-10 or ISBN-13 format, or leave ISBN blank.";
    else if (!/^\d{1,5}$/.test(copies) || totalCopies < 1 || totalCopies > 10000) error = "Total copies must be a whole number from 1 to 10,000.";
    else if (normalizedIsbn ? isbnSeen.has(normalizedIsbn) : nameSeen.has(name)) error = "This book is already listed in the catalog or spreadsheet.";
    if (error) return { line, title, error };
    if (normalizedIsbn) isbnSeen.add(normalizedIsbn);
    nameSeen.add(name);
    return { line, title, data: { title, author: author || null, isbn: normalizedIsbn.toUpperCase() || null, category: category || null,
      shelfLocation: shelfLocation || null, totalCopies, availableCopies: totalCopies } };
  });
}

const bulk = asyncHandler(async (req, res) => {
  if (req.impersonatedBy) throw fail(403, "Bulk catalog changes are unavailable in support mode");
  if (!req.file) throw fail(400, "Choose a CSV or Excel file");
  const { action } = req.params;
  if (!["preview", "import"].includes(action)) throw fail(404, "Choose preview or import");
  const tenantId = tenantOf(req);
  const rows = readRows(req.file.buffer, columns, rowLimit);
  const result = action === "preview" ? await validate(prisma, tenantId, rows) : await serializable(async (tx) => {
    const checked = await validate(tx, tenantId, rows);
    const valid = checked.filter(({ data }) => data);
    if (valid.length) {
      await tx.libraryBook.createMany({ data: valid.map(({ data }) => ({ ...data, tenantId, id: newId() })) });
      await record(tx, req, "LibraryBook", null, `Imported ${valid.length} book catalog rows`);
    }
    return checked;
  });
  const valid = result.filter(({ data }) => data).length;
  reply(res, action === "preview" ? "Preview ready" : `Imported ${valid} book catalog rows`, {
    valid, imported: action === "import" ? valid : 0,
    rows: result.map(({ line, title, error }) => ({ line, title, error })),
  });
});

module.exports = { template, bulk };
