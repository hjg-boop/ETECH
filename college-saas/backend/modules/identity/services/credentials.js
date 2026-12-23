const prisma = require("../../../services/db/prisma");
const { shape } = require("../../operations/services/operations");

const students = { user: { select: { name: true, photo: true } }, branch: true };
function studentShape(row) {
  return row && { ...shape(row), branch: shape(row.branch) };
}

async function student(tenantId, where) {
  return studentShape(await prisma.student.findFirst({ where: { tenantId, ...where }, include: students }));
}

async function faculty(tenantId, where) {
  const row = await prisma.faculty.findFirst({
    where: { tenantId, ...where }, include: { user: { select: { name: true, photo: true } }, department: true },
  });
  return row && { ...shape(row), department: shape(row.department) };
}

module.exports = { student, faculty, students, studentShape };
