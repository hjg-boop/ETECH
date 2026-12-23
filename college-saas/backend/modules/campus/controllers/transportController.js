const asyncHandler = require("express-async-handler");
const { Prisma } = require("@prisma/client");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { fail, tenantOf, shape, reply, mine, studentName, shapeStudent, text, quantity, serializable } = require("../../operations/services/operations");
const { hashKey, newKey, validLocation, publicStatus, pickBusFields, TRIP_TIMEOUT_MS } = require("../../../utils/tracking");
const { tenantUrl } = require("../../../utils/tenantUrl");
const { eligibleStudent, recordChange } = require("../../people/services/studentEligibility");
const { currentAcademicYear } = require("../../academics/services/academicYear");

function safeBus(row, admin = false) {
  const { trackKeyHash, lastPingAt, ...safe } = row;
  return { ...shape(safe), ...(admin ? { hasDriverLink: Boolean(trackKeyHash) } : {}), ...publicStatus(row) };
}
const allocationShape = (row) => ({
  ...shape(row), bus: row.bus ? safeBus(row.bus) : row.busId, student: shapeStudent(row.student) || row.studentId,
});

function busInput(body, create = false) {
  const data = pickBusFields(body);
  for (const field of ["busNumber", "routeName", "driverName", "driverPhone"]) {
    const required = field === "busNumber" || field === "routeName";
    if (data[field] !== undefined || (create && required)) data[field] = text(data[field], field, required);
  }
  if (data.capacity !== undefined) data.capacity = quantity(data.capacity, "capacity", 1);
  if (data.stops !== undefined && !Array.isArray(data.stops)) throw fail(400, "Stops must be a list");
  if (data.active !== undefined && typeof data.active !== "boolean") throw fail(400, "Invalid active status");
  return data;
}

function busError(error) {
  if (error.code === "P2025") throw fail(404, "Bus not found");
  if (error.code === "P2002") throw fail(409, "This bus number already exists in the college");
  throw error;
}

const expireStaleTrips = (req) => {
  const before = new Date(Date.now() - TRIP_TIMEOUT_MS);
  return prisma.bus.updateMany({
    where: { tenantId: tenantOf(req), tripActive: true, OR: [{ lastPingAt: { lt: before } }, { lastPingAt: null, tripStartedAt: { lt: before } }] },
    data: { tripActive: false },
  });
};

const getBuses = asyncHandler(async (req, res) => {
  const rows = await prisma.bus.findMany({
    where: { tenantId: tenantOf(req) }, include: { _count: { select: { allocations: true } } }, orderBy: { busNumber: "asc" },
  });
  reply(res, "Buses fetched", rows.map(({ _count, ...row }) => ({ ...safeBus(row, true), studentCount: _count.allocations })));
});

const createBus = asyncHandler(async (req, res) => {
  const row = await prisma.bus.create({ data: { ...busInput(req.body, true), id: newId(), tenantId: tenantOf(req) } }).catch(busError);
  reply(res, "Bus added", safeBus(row), 201);
});

const updateBus = asyncHandler(async (req, res) => {
  const row = await prisma.bus.update({ where: { id: req.params.id, tenantId: tenantOf(req) }, data: busInput(req.body) }).catch(busError);
  reply(res, "Bus updated", safeBus(row));
});

const deleteBus = asyncHandler(async (req, res) => {
  await prisma.bus.delete({ where: { id: req.params.id, tenantId: tenantOf(req) } }).catch(busError);
  reply(res, "Bus removed", {});
});

const allocateStudent = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const studentId = text(req.body.student, "student", true);
  const busId = text(req.body.bus, "bus", true);
  const stop = text(req.body.stop, "stop");
  let row;
  try {
    const academicYear = await currentAcademicYear(tenantId);
    row = await serializable(async tx => {
      const allocation = await tx.transportAllocation.upsert({
        where: {tenantId_studentId:{tenantId,studentId}},
        create:{id:newId(),tenantId,studentId,busId,stop},update:{busId,stop},
      });
      const changes={usesCollegeBus:true};
      await tx.student.update({where:{tenantId_id:{tenantId,id:studentId}},data:changes});
      await require("../../finance/controllers/feeController").ensureFeeAccountTx(tx,tenantId,studentId,academicYear,req.user.id,{reconcile:["transport"]});
      await recordChange(tx,req,tenantId,studentId,changes,{hostel:0,transport:0},"bus-allocation");
      return allocation;
    });
  } catch (error) {
    if (error.code === "P2003") throw fail(404, "Student or bus not found");
    throw error;
  }
  reply(res, "Student allocated", allocationShape(row), 201);
});

const listAllocations = asyncHandler(async (req, res) => {
  const where = { tenantId: tenantOf(req) };
  if (req.query.bus) where.busId = String(req.query.bus);
  const rows = await prisma.transportAllocation.findMany({ where, include: { student: studentName } });
  reply(res, "Allocations", rows.map(allocationShape));
});

const removeAllocation = asyncHandler(async (req, res) => {
  const deleted = await prisma.transportAllocation.deleteMany({ where: { id: req.params.id, tenantId: tenantOf(req) } });
  if (!deleted.count) throw fail(404, "Allocation not found");
  reply(res, "Allocation removed", {});
});

const studentAllocation = (tenantId, studentId) => prisma.transportAllocation.findUnique({
  where: { tenantId_studentId: { tenantId, studentId } }, include: { bus: true },
});

const getMyAllocation = asyncHandler(async (req, res) => {
  const student = await eligibleStudent(req,"transport");
  const row = student && await studentAllocation(tenantOf(req), student.id);
  reply(res, "Allocation fetched", row ? allocationShape(row) : null);
});

async function busStatusForStudent(tenantId, studentId) {
  const row = await studentAllocation(tenantId, String(studentId));
  if (!row) return null;
  const { busNumber, routeName, driverName, stops } = row.bus;
  return { bus: { busNumber, routeName, driverName, stops }, stop: row.stop, ...publicStatus(row.bus) };
}

const getMyBusLocation = asyncHandler(async (req, res) => {
  const student = await eligibleStudent(req,"transport");
  const data = student ? await busStatusForStudent(tenantOf(req), student.id) : null;
  reply(res, data ? "Bus location" : "No bus", data);
});

const clearLocation = { lastLocation: Prisma.DbNull, lastPingAt: null };
const createDriverLink = asyncHandler(async (req, res) => {
  const token = newKey();
  await prisma.bus.update({
    where: { id: req.params.id, tenantId: tenantOf(req) },
    data: { trackKeyHash: hashKey(token), tripActive: false, tripStartedAt: null, ...clearLocation },
  }).catch(busError);
  reply(res, "Driver link created", { url: tenantUrl(req.tenant, `/driver/${token}`) });
});

async function driverBus(req) {
  const token = req.get("x-driver-key");
  if (!token || token.length < 32 || token.length > 128) throw fail(401, "Invalid driver link");
  const where = { tenantId: tenantOf(req), trackKeyHash: hashKey(token), active: true };
  const bus = await prisma.bus.findFirst({ where });
  if (!bus) throw fail(401, "This driver link is no longer valid. Ask the college for a new one.");
  return { bus, where: { ...where, id: bus.id } };
}

const driverInfo = asyncHandler(async (req, res) => {
  const { bus: { busNumber, routeName, driverName, tripActive } } = await driverBus(req);
  reply(res, "Bus", { busNumber, routeName, driverName, tripActive });
});

const driverStart = asyncHandler(async (req, res) => {
  const { where } = await driverBus(req);
  const updated = await prisma.bus.updateMany({ where, data: { tripActive: true, tripStartedAt: new Date(), ...clearLocation } });
  if (!updated.count) throw fail(401, "This driver link is no longer valid.");
  reply(res, "Trip started", {});
});

const driverStop = asyncHandler(async (req, res) => {
  const { where } = await driverBus(req);
  const updated = await prisma.bus.updateMany({ where, data: { tripActive: false, tripStartedAt: null, ...clearLocation } });
  if (!updated.count) throw fail(401, "This driver link is no longer valid.");
  reply(res, "Trip ended", {});
});

const driverPing = asyncHandler(async (req, res) => {
  const location = validLocation(req.body);
  if (!location) throw fail(400, "Invalid location");
  const { bus, where } = await driverBus(req);
  const at = new Date();
  const updated = await prisma.bus.updateMany({
    where: { ...where, tripActive: true, tripStartedAt: bus.tripStartedAt },
    data: { lastPingAt: at, lastLocation: { ...location, at: at.toISOString() } },
  });
  if (!updated.count) throw fail(409, "Start the trip first.");
  reply(res, "OK", {});
});

module.exports = {
  getBuses, createBus, updateBus, deleteBus, allocateStudent, listAllocations, removeAllocation, getMyAllocation,
  getMyBusLocation, busStatusForStudent, createDriverLink, driverInfo, driverStart, driverStop, driverPing, expireStaleTrips,
};
