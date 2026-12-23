const prisma = require("../../../services/db/prisma");

async function currentAcademicYear(tenantId) {
  const settings = await prisma.collegeSettings.findUnique({ where: { tenantId }, select: { currentAcademicYear: true } });
  if (settings?.currentAcademicYear) return settings.currentAcademicYear;
  const row = await prisma.academicYear.findFirst({ where: { tenantId, isCurrent: true }, select: { label: true } });
  if (row) return row.label;
  const today = new Date();
  const year = today.getMonth() >= 5 ? today.getFullYear() : today.getFullYear() - 1;
  return `${year}-${String(year + 1).slice(-2)}`;
}

module.exports = { currentAcademicYear };
