const prisma = require("../db/prisma");

const fail = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const tenantOf = (req) => {
  if (!req.tenant?._id) throw fail(404, "College context is missing");
  return String(req.tenant._id);
};
const shape = (row) => row && { ...row, _id: row.id };
const reply = (res, message, data, status = 200) => res.status(status).json({ success: true, message, data });
const mine = (req) => prisma.student.findFirst({
  where: { tenantId: tenantOf(req), userId: String(req.user._id) }, select: { id: true },
});
const studentName = { select: { id: true, rollNumber: true, user: { select: { id: true, name: true } } } };
const shapeStudent = (student) => student && { ...shape(student), user: shape(student.user) };

function text(value, field, required = false) {
  if (typeof value === "string" && (!required || value.trim())) return value.trim();
  if (value == null && !required) return null;
  throw fail(400, `Enter a valid ${field}`);
}

function quantity(value, field, minimum = 0) {
  if (!["number", "string"].includes(typeof value) || String(value).trim() === "") throw fail(400, `Enter a valid ${field}`);
  const number = Number(value);
  if (!Number.isInteger(number) || number < minimum || number > 2147483647) throw fail(400, `Enter a valid ${field}`);
  return number;
}

async function serializable(work, options = {}) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(work, { isolationLevel: "Serializable", ...options });
    } catch (error) {
      if (error.code !== "P2034") throw error;
    }
  }
  throw fail(409, "Records changed during this operation. Try again.");
}

module.exports = { fail, tenantOf, shape, reply, mine, studentName, shapeStudent, text, quantity, serializable };
