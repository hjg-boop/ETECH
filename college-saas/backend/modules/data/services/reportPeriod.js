const { Prisma } = require("@prisma/client");
const { day } = require("../../operations/services/campusWorkflow");
const { fail } = require("../../operations/services/operations");

function reportPeriod(query, column) {
  const midnight = (date) => day(date, "report date").getTime() - 330 * 60000;
  const start = query.from ? new Date(midnight(query.from)) : null;
  const end = query.through ? new Date(midnight(query.through) + 86400000) : null;
  if (start && end && start >= end) throw fail(400, "The end date must be on or after the start date");
  return Prisma.sql`
    ${start ? Prisma.sql`AND ${column} >= ${start}` : Prisma.empty}
    ${end ? Prisma.sql`AND ${column} < ${end}` : Prisma.empty}
  `;
}

module.exports = { reportPeriod };
