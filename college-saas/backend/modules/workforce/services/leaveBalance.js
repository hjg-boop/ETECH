const { fail } = require("../../operations/services/operations");
const { today } = require("../../operations/services/campusWorkflow");

function unitsFor(policy, start, end, halfDay) {
  if (halfDay && start.getTime() !== end.getTime()) throw fail(400, "Half-day leave must be on one date");
  let total = 0;
  for (let timestamp = start.getTime(); timestamp <= end.getTime(); timestamp += 86400000) {
    const weekday = new Date(timestamp).getUTCDay();
    if (policy.excludeWeekends && (weekday === 0 || weekday === 6)) continue;
    total += halfDay ? 1 : 2;
  }
  if (!total) throw fail(400, "The dates contain no chargeable leave days");
  return total;
}

async function balance(db, policy, requesterId, excludeId) {
  const scope = { tenantId: policy.tenantId, requesterId, kind: "leave" };
  const current = await db.campusCase.groupBy({
    by: ["state"], where: {
      ...scope, leavePolicyId: policy.id, state: { in: ["approved", "open"] }, ...(excludeId && { id: { not: excludeId } }),
    }, _sum: { leaveUnits: true },
  });
  const approved = current.find((row) => row.state === "approved")?._sum.leaveUnits || 0;
  const reserved = current.find((row) => row.state === "open")?._sum.leaveUnits || 0;
  if (policy.unlimited) return { approved, reserved, carried: 0, available: null };
  let carried = 0;
  if (policy.carryLimitUnits) {
    const key = { tenantId: policy.tenantId, year: policy.year - 1, code: policy.code };
    const previous = await db.leavePolicy.findUnique({ where: { tenantId_year_code: key } });
    if (previous && !previous.unlimited) {
      const usage = await db.campusCase.aggregate({
        where: { ...scope, leavePolicyId: previous.id, state: { in: ["approved", "open"] } }, _sum: { leaveUnits: true },
      });
      carried = Math.min(policy.carryLimitUnits, Math.max(0, previous.allowanceUnits - (usage._sum.leaveUnits || 0)));
    }
  }
  return { approved, reserved, carried, available: policy.allowanceUnits + carried - approved - reserved };
}

async function prepareLeave(db, { tenantId, requesterId, policyId, startDate, endDate, halfDay }) {
  const year = startDate.getUTCFullYear();
  if (policyId != null && typeof policyId !== "string") throw fail(400, "Choose a leave policy");
  if (!policyId) {
    const configured = await db.leavePolicy.findFirst({
      where: { tenantId, year: { gte: year, lte: endDate.getUTCFullYear() } }, select: { id: true },
    });
    if (configured || halfDay) throw fail(400, "Choose a leave policy for the requested dates");
    return {};
  }
  if (year < today().getUTCFullYear()) throw fail(409, "The policy year has closed for new requests");
  if (year !== endDate.getUTCFullYear()) throw fail(400, "Submit separate requests for different calendar years");
  const policy = await db.leavePolicy.findFirst({ where: { tenantId, id: policyId, year } });
  if (!policy) throw fail(404, "Leave policy not found for this calendar year");
  const leaveUnits = unitsFor(policy, startDate, endDate, halfDay);
  const { available } = await balance(db, policy, requesterId);
  if (available !== null && available < leaveUnits) throw fail(409, "Insufficient leave balance");
  return { leavePolicyId: policy.id, leaveUnits, leaveHalfDay: halfDay };
}

module.exports = { balance, prepareLeave };
