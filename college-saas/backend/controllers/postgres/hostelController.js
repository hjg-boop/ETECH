const asyncHandler = require("express-async-handler");
const prisma = require("../../services/db/prisma");
const { newId } = require("../../services/db/id");
const { fail, tenantOf, shape, reply, mine, studentName, shapeStudent, text, quantity, serializable } = require("../../services/postgres/operations");

const hostelInclude = { rooms: { include: { occupants: { include: { student: { select: { id: true, rollNumber: true } } } } } } };
const complaintInclude = { student: studentName, hostel: { select: { id: true, name: true } } };
const hostelShape = (row, populated) => ({
  ...shape(row),
  rooms: row.rooms.map((room) => ({
    ...shape(room), occupants: room.occupants.map(({ student }) => populated ? shape(student) : student.id),
  })),
});
const complaintShape = (row) => ({ ...shape(row), hostel: shape(row.hostel) || row.hostelId, student: shapeStudent(row.student) || row.studentId });
const hostelForStudent = (tenantId, studentId) => prisma.hostelOccupancy.findFirst({
  where: { tenantId, studentId }, include: { room: { include: { hostel: true } } }, orderBy: { roomId: "asc" },
});

const getHostels = asyncHandler(async (req, res) => {
  const rows = await prisma.hostel.findMany({ where: { tenantId: tenantOf(req) }, include: hostelInclude });
  reply(res, "Hostels fetched", rows.map((row) => hostelShape(row, true)));
});

const createHostel = asyncHandler(async (req, res) => {
  const { name, type, warden, wardenPhone } = req.body;
  if (type !== "Boys" && type !== "Girls") throw fail(400, "Choose Boys or Girls");
  const data = { id: newId(), tenantId: tenantOf(req), name: text(name, "hostel name", true), type,
    warden: text(warden, "warden"), wardenPhone: text(wardenPhone, "warden phone") };
  const row = await prisma.hostel.create({ data, include: hostelInclude });
  reply(res, "Hostel added", hostelShape(row, false), 201);
});

const addRoom = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const { roomNumber, capacity } = req.body;
  try {
    const row = await prisma.hostel.update({
      where: { id: req.params.id, tenantId },
      data: { rooms: { create: { id: newId(), roomNumber: text(roomNumber, "room number", true), capacity: quantity(capacity || 2, "capacity", 1) } } },
      include: hostelInclude,
    });
    reply(res, "Room added", hostelShape(row, false), 201);
  } catch (error) {
    if (error.code === "P2025") throw fail(404, "Hostel not found");
    throw error;
  }
});

const allocateRoom = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const studentId = text(req.body.studentId, "student", true);
  const row = await serializable(async (tx) => {
    const room = await tx.hostelRoom.findFirst({
      where: { id: req.params.roomId, hostelId: req.params.id, tenantId },
      include: { _count: { select: { occupants: true } } },
    });
    if (!room) throw fail(404, "Room not found");
    if (room._count.occupants >= room.capacity) throw fail(400, "Room is at full capacity");
    if (!(await tx.student.findFirst({ where: { id: studentId, tenantId }, select: { id: true } }))) throw fail(404, "Student not found");
    await tx.hostelOccupancy.create({ data: { tenantId, roomId: room.id, studentId } });
    return tx.hostel.findUnique({ where: { id: room.hostelId, tenantId }, include: hostelInclude });
  }).catch((error) => {
    if (error.code === "P2002") throw fail(400, "Student already allocated to this room");
    throw error;
  });
  reply(res, "Student allocated", hostelShape(row, false));
});

const getMyHostel = asyncHandler(async (req, res) => {
  const student = await mine(req);
  const found = student && await hostelForStudent(tenantOf(req), student.id);
  if (!found) return reply(res, "Hostel fetched", null);
  const { id, name, type, warden, wardenPhone } = found.room.hostel;
  reply(res, "Hostel fetched", { hostel: { _id: id, name, type, warden, wardenPhone }, room: { _id: found.room.id, roomNumber: found.room.roomNumber } });
});

const getComplaints = asyncHandler(async (req, res) => {
  const rows = await prisma.hostelComplaint.findMany({
    where: { tenantId: tenantOf(req) }, include: complaintInclude, orderBy: { createdAt: "desc" },
  });
  reply(res, "Complaints fetched", rows.map(complaintShape));
});

const getMyComplaints = asyncHandler(async (req, res) => {
  const student = await mine(req);
  const rows = student ? await prisma.hostelComplaint.findMany({
    where: { tenantId: tenantOf(req), studentId: student.id }, orderBy: { createdAt: "desc" },
  }) : [];
  reply(res, "Complaints fetched", rows.map(complaintShape));
});

const createComplaint = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const student = await mine(req);
  if (!student) throw fail(400, "Student profile not found");
  const allocation = await hostelForStudent(tenantId, student.id);
  if (!allocation) throw fail(400, "You are not currently allocated to a hostel");
  const row = await prisma.hostelComplaint.create({ data: {
    id: newId(), tenantId, studentId: student.id, hostelId: allocation.room.hostelId,
    subject: text(req.body.subject, "subject", true), description: text(req.body.description, "description"),
  } });
  reply(res, "Complaint submitted", complaintShape(row), 201);
});

const updateComplaintStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!["open", "in_progress", "resolved"].includes(status)) throw fail(400, "Invalid complaint status");
  try {
    const row = await prisma.hostelComplaint.update({ where: { id: req.params.id, tenantId: tenantOf(req) }, data: { status } });
    reply(res, "Complaint updated", complaintShape(row));
  } catch (error) {
    if (error.code === "P2025") throw fail(404, "Complaint not found");
    throw error;
  }
});

module.exports = { getHostels, createHostel, addRoom, allocateRoom, getMyHostel, getComplaints, getMyComplaints, createComplaint, updateComplaintStatus };
