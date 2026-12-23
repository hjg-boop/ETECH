const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { fail, tenantOf } = require("../../operations/services/operations");

const allocationCount = { select: { hostelOccupancies: true, transportAllocations: true } };
const eligibility = (student) => ({
  hostel: student?.residence === "hosteller" || (student?._count?.hostelOccupancies || 0) > 0,
  transport: student?.usesCollegeBus === true,
});
function warnings(student, account) {
  const messages = [], state = eligibility(student);
  const allocated = student._count?.hostelOccupancies || 0;
  const has = category => Boolean(account?.heads?.some(h => h.category === category));
  if (student.residence !== "hosteller" && allocated) messages.push("Day scholar has a hostel allocation.");
  if (student.residence === "hosteller" && !allocated) messages.push("Hosteller has no room allocation.");
  if (allocated > 1) messages.push("Student has multiple hostel room allocations.");
  if (student.residence !== "hosteller" && has("hostel")) messages.push("Hostel fee retained for a non-hosteller; review the account.");
  if (!state.hostel && account?.hostelOpted && !has("hostel")) messages.push("Hostel fee option is enabled for a day scholar; review the account.");
  if (state.hostel && !has("hostel")) messages.push("Hostel fee is not configured or applied.");
  if (!state.transport && (student._count?.transportAllocations || 0)) messages.push("Bus allocation exists without the bus flag.");
  if (!state.transport && has("transport")) messages.push("Transport fee retained for a non-bus student; review the account.");
  if (state.transport && !has("transport")) messages.push("Transport fee is not configured or applied.");
  return messages;
}
const studentSelect = { id: true, residence: true, usesCollegeBus: true, _count: allocationCount };
async function eligibleStudent(req, service) {
  const student = await prisma.student.findFirst({
    where: { tenantId: tenantOf(req), userId: String(req.user.id || req.user._id) }, select: studentSelect,
  });
  if (!student || !eligibility(student)[service]) throw fail(403, service === "hostel" ?
    "Hostel is available only to students staying in the hostel." : "Transport is available only to students using the college bus.");
  return student;
}
async function releaseDisabled(tx, tenantId, studentId, changes) {
  const hostel = changes.residence === "day_scholar" ?
    (await tx.hostelOccupancy.deleteMany({ where: { tenantId, studentId } })).count : 0;
  const transport = changes.usesCollegeBus === false ?
    (await tx.transportAllocation.deleteMany({ where: { tenantId, studentId } })).count : 0;
  return { hostel, transport };
}
async function recordChange(tx, req, tenantId, studentId, changes, released, source) {
  await tx.auditLog.create({ data: {
    id: newId(), tenantId, userId: String(req.user.id || req.user._id), role: req.user.role,
    module: "student-services", action: "student_services_changed", entityType: "student", entityId: studentId,
    meta: { changes, released, source },
  } });
}
module.exports = { allocationCount, eligibility, warnings, studentSelect, eligibleStudent, releaseDisabled, recordChange };
