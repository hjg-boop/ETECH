const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { reply, tenantOf, studentName, shapeStudent } = require("../../operations/services/operations");

module.exports = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 120) : "";
  const rows = await prisma.student.findMany({
    where: {
      tenantId: tenantOf(req),
      ...(search && {
        OR: [
          { rollNumber: { contains: search, mode: "insensitive" } },
          { user: { name: { contains: search, mode: "insensitive" } } },
        ],
      }),
    },
    ...studentName,
    orderBy: { rollNumber: "asc" },
    take: 25,
  });
  reply(res, "Student matches", rows.map(shapeStudent));
});
