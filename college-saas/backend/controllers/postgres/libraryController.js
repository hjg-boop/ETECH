const asyncHandler = require("express-async-handler");
const prisma = require("../../services/db/prisma");
const { newId } = require("../../services/db/id");
const { fail, tenantOf, shape, reply, mine, studentName, shapeStudent, text, quantity, serializable } = require("../../services/postgres/operations");

const { day, field, record, today } = require("../../services/postgres/campusWorkflow");

const { claim } = require("../../services/postgres/libraryReservations");
const { assignCopy } = require("../../services/postgres/libraryInventory");

const fields = ["title", "author", "isbn", "category", "shelfLocation"];
const issueShape = (row) => ({ ...shape(row), book: shape(row.book) || row.bookId, student: shapeStudent(row.student) || row.studentId });
const copyData = (body) => Object.fromEntries(fields.filter((field) => body[field] !== undefined).map((field) => [field, text(body[field], field, field === "title")]));

const getBooks = asyncHandler(async (req, res) => {
  const where = { tenantId: tenantOf(req) };
  const search = String(req.query.search || "").trim().replace(/[\\%_]/g, "\\$&");
  if (search) where.OR = ["title", "author", "isbn"].map((field) => ({ [field]: { contains: search, mode: "insensitive" } }));
  const rows = await prisma.libraryBook.findMany({ where, orderBy: { title: "asc" } });
  reply(res, "Books fetched", rows.map(shape));
});

const createBook = asyncHandler(async (req, res) => {
  const data = copyData(req.body);
  if (!data.title) throw fail(400, "Title is required");
  const totalCopies = quantity(req.body.totalCopies ?? 1, "number of copies");
  const row = await prisma.libraryBook.create({ data: { ...data, id: newId(), tenantId: tenantOf(req), totalCopies, availableCopies: totalCopies } });
  reply(res, "Book added", shape(row), 201);
});

const updateBook = asyncHandler(async (req, res) => {
  const where = { id: req.params.id, tenantId: tenantOf(req) };
  const data = copyData(req.body);
  const row = await serializable(async (tx) => {
    const book = await tx.libraryBook.findUnique({ where });
    if (!book) throw fail(404, "Book not found");
    if (req.body.totalCopies !== undefined) {
      const totalCopies = quantity(req.body.totalCopies, "number of copies");
      if (book.trackCopies && totalCopies !== book.totalCopies) throw fail(409, "Manage tracked quantities through the copy inventory");
      if (book.trackCopies) return tx.libraryBook.update({ where, data });
      const checkedOut = book.totalCopies - book.availableCopies;
      if (totalCopies < checkedOut) throw fail(409, "Total copies cannot be lower than checked-out copies");
      return tx.libraryBook.update({ where, data: { ...data, totalCopies, availableCopies: totalCopies - checkedOut } });
    }
    return tx.libraryBook.update({ where, data });
  });
  reply(res, "Book updated", shape(row));
});

const deleteBook = asyncHandler(async (req, res) => {
  try {
    await prisma.libraryBook.delete({ where: { id: req.params.id, tenantId: tenantOf(req) } });
  } catch (error) {
    if (error.code === "P2025") throw fail(404, "Book not found");
    if (error.code === "P2003") throw fail(409, "This book has issue records and cannot be deleted.");
    throw error;
  }
  reply(res, "Book deleted", {});
});

const issueBook = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const bookId = text(req.body.bookId, "book", true);
  const studentId = text(req.body.studentId, "student", true);
  const dueDate = req.body.dueDate ? new Date(req.body.dueDate) : new Date(Date.now() + 14 * 86400000);
  if (!Number.isFinite(dueDate.getTime())) throw fail(400, "Invalid due date");
  const row = await serializable(async (tx) => {
    const book = await tx.libraryBook.findUnique({ where: { id: bookId, tenantId } });
    if (!book) throw fail(404, "Book not found");
    if (book.availableCopies < 1) throw fail(400, "No copies available");
    if (!(await tx.student.findFirst({ where: { tenantId, id: studentId }, select: { id: true } }))) throw fail(404, "Student not found");
    await claim(tx, { tenantId, bookId, studentId, availableCopies: book.availableCopies });
    const copyId = await assignCopy(tx, book, req.body.barcode);
    await tx.libraryBook.update({ where: { id: bookId, tenantId }, data: { availableCopies: { decrement: 1 } } });
    return tx.libraryIssue.create({ data: { id: newId(), tenantId, bookId, studentId, dueDate, copyId },
      include: { copy: { select: { barcode: true } } } });
  });
  reply(res, "Book issued", issueShape(row), 201);
});

const returnBook = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const where = { id: req.params.id, tenantId };
  const { condition = "available" } = req.body || {};
  const manualFine = Object.hasOwn(req.body || {}, "finePaise");
  let finePaise = manualFine ? req.body.finePaise : 0;
  if (!["available", "damaged", "lost"].includes(condition)) throw fail(400, "Choose the condition of the returned copy");
  if (manualFine && (!Number.isSafeInteger(finePaise) || finePaise < 0 || finePaise > 100000000)) throw fail(400, "Enter a valid fine amount in paise");
  const suppliedReason = req.body?.reason;
  if (suppliedReason != null && (typeof suppliedReason !== "string" || suppliedReason.trim().length > 240)) throw fail(400, "Return or fine reason must be 240 characters or fewer");
  if (req.impersonatedBy && (manualFine || condition !== "available")) throw fail(403, "Condition and fine changes are unavailable in support mode");
  const row = await serializable(async (tx) => {
    const current = await tx.libraryIssue.findUnique({ where });
    if (!current) throw fail(404, "Issue record not found");
    if (current.status !== "issued") throw fail(400, "Already returned");
    if (condition !== "available" && !current.copyId) throw fail(409, "Lost and damaged condition tracking requires a registered copy");
    let fineReason = suppliedReason?.trim() || null;
    if (!manualFine) {
      const policy = await tx.libraryFinePolicy.findUnique({ where: { tenantId } });
      if (policy?.enabled) {
        const daysLate = Math.floor((today().getTime() - day(current.dueDate.toISOString().slice(0, 10), "due date").getTime()) / 86400000);
        const chargeableDays = Math.max(0, daysLate - policy.graceDays);
        finePaise = chargeableDays * policy.perDayPaise;
        if (policy.maxFinePaise != null) finePaise = Math.min(finePaise, policy.maxFinePaise);
        if (finePaise > 0) fineReason = `Automatic overdue fine: ${chargeableDays} day(s) after ${policy.graceDays} grace day(s)`;
      }
    }
    fineReason = field(fineReason, "return or fine reason", 240, finePaise > 0 || condition !== "available");
    if (current.copyId) await tx.libraryCopy.update({ where: { id: current.copyId, tenantId }, data: { state: condition } });
    if (condition === "available") {
      await tx.libraryBook.update({ where: { id: current.bookId, tenantId }, data: { availableCopies: { increment: 1 } } });
    }
    const status = condition === "available" ? "returned" : condition;
    if (finePaise || condition !== "available") await record(tx, req, "LibraryIssue", current.id, `Closed loan as ${status} with fine ${finePaise} paise: ${fineReason}`);
    return tx.libraryIssue.update({ where, data: { status, returnDate: condition === "lost" ? null : new Date(),
      finePaise, fineState: finePaise ? "pending" : null, fineReason } });
  });
  reply(res, "Book returned", issueShape(row));
});

const settleFine = asyncHandler(async (req, res) => {
  if (req.impersonatedBy) throw fail(403, "Fine settlement is unavailable in support mode");
  const tenantId = tenantOf(req);
  const { outcome } = req.body || {};
  if (!["paid", "waived"].includes(outcome)) throw fail(400, "Choose paid or waived");
  const reference = field(req.body.reference, "receipt reference or waiver reason", 240);
  await serializable(async (tx) => {
    const where = { id: req.params.id, tenantId, fineState: "pending" };
    const result = await tx.libraryIssue.updateMany({ where, data: {
      fineState: outcome, fineReference: reference, fineSettledAt: new Date(),
    } });
    if (!result.count) throw fail(404, "Pending library fine not found");
    await record(tx, req, "LibraryIssue", req.params.id, `Library fine ${outcome}: ${reference}`);
  });
  reply(res, "Library fine updated", {});
});

const renewBook = asyncHandler(async (req, res) => {
  if (req.impersonatedBy) throw fail(403, "Library renewals are unavailable in support mode");
  const tenantId = tenantOf(req);
  const where = { id: req.params.id, tenantId };
  const dueDate = day(req.body?.dueDate, "new due date");
  const expected = day(req.body?.expectedDueDate, "current due date");
  const reason = field(req.body?.reason, "renewal reason", 240);
  const row = await serializable(async (tx) => {
    const current = await tx.libraryIssue.findUnique({ where });
    if (!current) throw fail(404, "Issue record not found");
    if (current.status !== "issued") throw fail(409, "Only an active loan can be renewed");
    const previous = current.dueDate.toISOString().slice(0, 10);
    if (expected.toISOString().slice(0, 10) !== previous) throw fail(409, "This loan's due date has changed. Refresh the library and try again.");
    if (dueDate <= expected || dueDate < today()) throw fail(400, "Choose a future due date after the current due date");
    const updated = await tx.libraryIssue.update({ where, data: { dueDate } });
    await record(tx, req, "LibraryIssue", current.id, `Renewed loan from ${previous} to ${req.body.dueDate}: ${reason}`);
    return updated;
  });
  reply(res, "Loan renewed", issueShape(row));
});

function loanFilter(req) {
  const tenantId = tenantOf(req);
  const { status, from, to } = req.query;
  const where = { tenantId };
  if (status === "overdue") Object.assign(where, { status: "issued", dueDate: { lt: today() } });
  else if (status) where.status = String(status);
  if (from || to) {
    const start = from ? day(from, "start date") : null;
    const end = to ? day(to, "end date") : null;
    if (start && end && start > end) throw fail(400, "Start date must be on or before the end date");
    const istOffset = 330 * 60000;
    where.issueDate = {
      ...(start && { gte: new Date(start.getTime() - istOffset) }),
      ...(end && { lt: new Date(end.getTime() + 86400000 - istOffset) }),
    };
  }
  return where;
}

const getIssues = asyncHandler(async (req, res) => {
  const rows = await prisma.libraryIssue.findMany({ where: loanFilter(req), include: { book: true, student: studentName, copy: { select: { barcode: true } } }, orderBy: { createdAt: "desc" } });
  reply(res, "Issues fetched", rows.map(issueShape));
});

const csvCell = (value) => {
  const text = String(value ?? "");
  const safe = /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
};
const dateText = (value) => value?.toISOString().slice(0, 10) || "";
const dateInIndia = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Asia/Kolkata" });

const exportIssues = asyncHandler(async (req, res) => {
  if (req.impersonatedBy) throw fail(403, "Library exports are unavailable in support mode");
  const loans = await prisma.libraryIssue.findMany({
    where: loanFilter(req), include: { book: true, student: studentName, copy: { select: { barcode: true } } },
    orderBy: [{ issueDate: "desc" }, { id: "asc" }], take: 10001,
  });
  if (loans.length > 10000) throw fail(400, "This report contains over 10,000 loans. Choose a smaller issue date range.");
  const startOfDay = today();
  const rows = loans.map((loan) => [
    loan.book.title, loan.student.rollNumber, loan.student.user?.name,
    loan.status === "issued" && loan.dueDate < startOfDay ? "overdue" : loan.status,
    dateInIndia.format(loan.issueDate), dateText(loan.dueDate), loan.returnDate ? dateInIndia.format(loan.returnDate) : "",
    loan.copy?.barcode, (loan.finePaise / 100).toFixed(2), loan.fineState,
  ]);
  res.set("Cache-Control", "private, no-store")
    .attachment("library-loans.csv").type("text/csv")
    .send([["Book", "Roll number", "Student", "Status", "Issued", "Due", "Returned", "Barcode", "Fine (INR)", "Fine status"], ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n"));
});

const getMyIssues = asyncHandler(async (req, res) => {
  const student = await mine(req);
  const rows = student ? await prisma.libraryIssue.findMany({
    where: { tenantId: tenantOf(req), studentId: student.id }, include: { book: true, copy: { select: { barcode: true } } }, orderBy: { createdAt: "desc" },
  }) : [];
  reply(res, "Issues fetched", rows.map(issueShape));
});

const getFinePolicy = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const row = await prisma.libraryFinePolicy.findUnique({ where: { tenantId } });
  reply(res, "Library fine policy", row || { tenantId, enabled: false, perDayPaise: 0, graceDays: 0, maxFinePaise: null });
});

const saveFinePolicy = asyncHandler(async (req, res) => {
  if (req.impersonatedBy) throw fail(403, "Library fine policies are unavailable in support mode");
  const { enabled, perDayPaise, graceDays, maxFinePaise } = req.body || {};
  if (typeof enabled !== "boolean") throw fail(400, "Choose whether automatic overdue fines are enabled");
  if (!Number.isSafeInteger(perDayPaise) || perDayPaise < 0 || perDayPaise > 10000000) throw fail(400, "Daily fine must be between ₹0 and ₹100,000");
  if (!Number.isSafeInteger(graceDays) || graceDays < 0 || graceDays > 365) throw fail(400, "Grace period must be 0 to 365 days");
  if (maxFinePaise !== null && maxFinePaise !== undefined && (!Number.isSafeInteger(maxFinePaise) || maxFinePaise < 1 || maxFinePaise > 1000000000)) throw fail(400, "Maximum fine must be between ₹0.01 and ₹10,000,000");
  if (enabled && perDayPaise < 1) throw fail(400, "Enter a daily fine amount to enable automatic fines");
  const tenantId = tenantOf(req);
  const row = await serializable(async (tx) => {
    const result = await tx.libraryFinePolicy.upsert({ where: { tenantId },
      create: { tenantId, enabled, perDayPaise, graceDays, maxFinePaise: maxFinePaise ?? null, updatedById: req.user.id },
      update: { enabled, perDayPaise, graceDays, maxFinePaise: maxFinePaise ?? null, updatedById: req.user.id },
    });
    await record(tx, req, "LibraryFinePolicy", tenantId, `Updated library overdue fine policy (${enabled ? "enabled" : "disabled"})`);
    return result;
  });
  reply(res, "Library fine policy saved", row);
});

module.exports = { getBooks, createBook, updateBook, deleteBook, issueBook, returnBook, renewBook, settleFine, getIssues, exportIssues, getMyIssues, getFinePolicy, saveFinePolicy };
