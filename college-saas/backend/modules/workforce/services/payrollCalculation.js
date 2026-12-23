const { Prisma } = require("@prisma/client");
const { fail } = require("../../operations/services/operations");
const { today, field } = require("../../operations/services/campusWorkflow");

function statutoryItems(entries, parseMoney) {
  if (entries == null) return [];
  if (!Array.isArray(entries) || entries.length > 10) throw fail(400, "Enter up to ten approved statutory deductions");
  const labels = new Set();
  return entries.map((entry) => {
    const { label, amount, reference } = entry || {};
    const name = field(label, "deduction name", 60);
    const id = name.toLowerCase();
    if (labels.has(id)) throw fail(400, "Each deduction name must be unique");
    labels.add(id);
    return {
      label: name, amount: parseMoney(amount).toFixed(2),
      reference: field(reference, "approval reference", 120),
    };
  });
}

function ruleBook(entries, parseMoney, parseMonth) {
  if (!Array.isArray(entries) || entries.length > 60) throw fail(400, "Enter up to 60 effective-dated rules");
  const result = [];
  for (const item of entries) {
    const { label, reference, fromMonth, throughMonth, type, value, ceiling } = item || {};
    const start = parseMonth(fromMonth);
    const end = throughMonth ? parseMonth(throughMonth) : null;
    const [named] = statutoryItems([{ label, reference, amount: "0" }], parseMoney);
    const rate = parseMoney(value);
    if ((end && end < start) || !["fixed", "basic_percent", "gross_percent"].includes(type) ||
      (type !== "fixed" && rate.greaterThan(100))) throw fail(400, "Check the rule date range and calculation");
    const cap = ceiling ? parseMoney(ceiling).toFixed(2) : null;
    const overlap = result.find((rule) => rule.label.toLowerCase() === named.label.toLowerCase() &&
      (!rule.throughMonth || start <= rule.throughMonth) && (!end || rule.fromMonth <= end));
    if (overlap) throw fail(400, "Effective months for the same deduction must not overlap");
    result.push({ label: named.label, reference: named.reference, fromMonth: start, throughMonth: end,
      type, value: rate.toFixed(2), ceiling: cap });
  }
  return result;
}

function applyRules(rules, month, basic, gross) {
  return rules.filter((rule) => rule.fromMonth <= month && (!rule.throughMonth || rule.throughMonth >= month))
    .map((rule) => {
      const basis = rule.type === "basic_percent" ? basic : gross;
      let charge = rule.type === "fixed" ? new Prisma.Decimal(rule.value) : basis.times(rule.value).dividedBy(100);
      if (rule.ceiling) charge = Prisma.Decimal.min(charge, new Prisma.Decimal(rule.ceiling));
      return { ...rule, amount: charge.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toFixed(2) };
    });
}

async function proration(tx, { tenantId, userId, month, creditApprovedLeave, halfDayPercent, fullDayPercent }) {
  const start = new Date(`${month}-01T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  if (end > today()) throw fail(409, "Attendance proration is available after the month closes");
  const monthDays = { gte: start, lt: end };
  const [shifts, punches, leave] = await Promise.all([
    tx.staffShift.findMany({ where: { tenantId, userId, day: monthDays }, select: { day: true, startTime: true, endTime: true } }),
    tx.staffAttendance.findMany({ where: { tenantId, userId, day: monthDays }, select: { day: true, checkedInAt: true, checkedOutAt: true } }),
    creditApprovedLeave ? tx.campusCase.findMany({
      where: { tenantId, requesterId: userId, kind: "leave", state: "approved", startDate: { lt: end }, endDate: { gte: start } },
      select: { startDate: true, endDate: true, leaveHalfDay: true,
        leavePolicy: { select: { paid: true, excludeWeekends: true } } },
    }) : [],
  ]);
  if (!shifts.length) throw fail(409, "No scheduled shifts were found for this month");
  const time = (clock) => {
    const [hours, minutes] = clock.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const byDay = new Map(punches.map((record) => [record.day.getTime(), record]));
  let attendedDays = 0;
  let creditedLeaveDays = 0;
  for (const { day, startTime, endTime } of shifts) {
    const punch = byDay.get(day.getTime());
    const weekend = [0, 6].includes(day.getUTCDay());
    const applicable = leave.find((row) => row.startDate <= day && row.endDate >= day &&
      (!row.leavePolicy || (row.leavePolicy.paid && !(weekend && row.leavePolicy.excludeWeekends))));
    const leaveShare = applicable ? (applicable.leaveHalfDay ? 0.5 : 1) : 0;
    if (punch && !(punch.checkedOutAt > punch.checkedInAt) && leaveShare < 1) {
      throw fail(409, "Resolve incomplete check-in records before prorating pay");
    }
    let worked = 0;
    if (punch?.checkedOutAt > punch?.checkedInAt) {
      if (halfDayPercent == null) worked = 1;
      else {
        const scheduled = time(endTime) - time(startTime);
        if (!Number.isFinite(scheduled) || scheduled <= 0) throw fail(409, "Correct invalid scheduled shift times first");
        const ratio = ((punch.checkedOutAt - punch.checkedInAt) / 60000) * 100 / scheduled;
        worked = ratio >= fullDayPercent ? 1 : ratio >= halfDayPercent ? 0.5 : 0;
      }
    }
    attendedDays += worked;
    creditedLeaveDays += Math.min(1 - worked, leaveShare);
  }
  const scheduledDays = shifts.length;
  const paidDays = attendedDays + creditedLeaveDays;
  return { scheduledDays, attendedDays, creditedLeaveDays, paidDays,
    ...(halfDayPercent != null && { halfDayPercent, fullDayPercent }) };
}

function calculate(values, statutory, attendance, rules, month, overtime) {
  const portion = (amount) => attendance
    ? amount.times(attendance.paidDays).dividedBy(attendance.scheduledDays).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
    : amount;
  const basic = portion(values.basic);
  const allowances = portion(values.allowances);
  const gross = basic.plus(allowances).plus(overtime?.amount || 0);
  const applied = [...statutory, ...applyRules(rules, month, basic, gross)];
  const labels = new Set(applied.map(({ label }) => label.toLowerCase()));
  if (labels.size !== applied.length) throw fail(400, "A manual deduction duplicates a configured deduction");
  const deductions = applied.reduce((sum, item) => sum.plus(item.amount), values.deductions);
  const netPay = gross.minus(deductions);
  if (gross.greaterThan("9999999999.99")) throw fail(400, "Gross earnings exceed the supported payroll limit");
  if (netPay.isNegative() || deductions.greaterThan("9999999999.99")) throw fail(400, "Deductions exceed the payable earnings");
  return { basic, allowances, deductions, netPay, applied };
}

module.exports = { statutoryItems, ruleBook, proration, calculate };
