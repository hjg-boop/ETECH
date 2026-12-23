const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { fail, reply, tenantOf, serializable, studentName } = require("../../operations/services/operations");
const { record } = require("../../operations/services/campusWorkflow");

const waiting = "waiting";
const orderBy = [{ createdAt: "asc" }, { id: "asc" }];
const isId = (value) => typeof value === "string" && /^[a-f0-9]{24}$/.test(value);
const includes = { book: { select: { title: true, availableCopies: true } }, student: studentName };

function verify(req) {
  if (req.impersonatedBy) throw fail(403, "Reservations are unavailable in support mode");
  return tenantOf(req);
}

const create = asyncHandler(async (req, res) => {
  const tenantId = verify(req);
  const { bookId } = req.body || {};
  if (!isId(bookId)) throw fail(400, "Choose a library book");
  let reservation;
  try {
    reservation = await serializable(async (tx) => {
      const student = await tx.student.findFirst({
        where: { tenantId, userId: req.user.id, studentStatus: "active" }, select: { id: true },
      });
      if (!student) throw fail(403, "An active student record is required to reserve a book");
      const book = await tx.libraryBook.findUnique({ where: { tenantId, id: bookId }, select: { id: true } });
      if (!book) throw fail(404, "Book not found");
      const where = { tenantId, bookId, studentId: student.id };
      const prior = await tx.libraryReservation.findFirst({ where: { ...where, status: waiting } });
      if (prior) return prior;
      if (await tx.libraryIssue.findFirst({ where: { ...where, status: "issued" }, select: { id: true } })) {
        throw fail(409, "You already have an open loan for this title");
      }
      return tx.libraryReservation.create({ data: { ...where, id: newId() } });
    });
  } catch (error) {
    if (error.code === "P2002") throw fail(409, "You already have a reservation for this title");
    if (error.code === "P2003") throw fail(409, "The book or student record changed. Reload the catalog.");
    throw error;
  }
  reply(res, "Reservation saved", reservation, 201);
});

const list = asyncHandler(async (req, res) => {
  const tenantId = verify(req);
  const isStudent = req.user.role === "student";
  const offset = Number(req.query.offset ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) throw fail(400, "Invalid reservation page");
  const rows = await prisma.libraryReservation.findMany({
    where: { tenantId, ...(isStudent ? { student: { userId: req.user.id } } : { status: waiting }) },
    include: includes, orderBy: isStudent ? [{ createdAt: "desc" }, { id: "desc" }] : orderBy,
    skip: offset, take: 26,
  });
  res.set("Cache-Control", "private, no-store");
  reply(res, "Reservations", { items: rows.slice(0, 25), hasMore: rows.length > 25 });
});

const cancel = asyncHandler(async (req, res) => {
  const tenantId = verify(req);
  const where = { tenantId, id: req.params.id, ...(req.user.role === "student" && { student: { userId: req.user.id } }) };
  await serializable(async (tx) => {
    const result = await tx.libraryReservation.updateMany({ where: { ...where, status: waiting },
      data: { status: "cancelled", closedAt: new Date() } });
    if (!result.count) throw fail(404, "Open reservation not found");
    await record(tx, req, "LibraryReservation", req.params.id, "Cancelled library reservation");
  });
  reply(res, "Reservation cancelled", {});
});

async function claim(tx, { tenantId, bookId, studentId, availableCopies }) {
  const where = { tenantId, bookId, status: waiting, student: { studentStatus: "active", user: { status: "active" } } };
  // Only the number of currently available copies is held for the earliest reservations.
  const queued = await tx.libraryReservation.findMany({
    where, select: { id: true, studentId: true }, orderBy, take: availableCopies,
  });
  const reservation = queued.find((row) => row.studentId === studentId);
  if (!reservation && queued.length >= availableCopies) throw fail(409, "Available copies are held for earlier reservations");
  if (reservation) await tx.libraryReservation.update({ where: { id: reservation.id }, data: { status: "fulfilled", closedAt: new Date() } });
}

module.exports = { create, list, cancel, claim };
