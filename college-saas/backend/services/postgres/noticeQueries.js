function liveNotices(tenantId, now = new Date()) {
  if (!tenantId) throw new Error("College context is missing");
  return { tenantId, OR: [{ expiryDate: null }, { expiryDate: { gte: now } }] };
}

async function visibleNotices(prisma, tenantId, user) {
  const where = liveNotices(tenantId);
  if (user.role === "staff") return { ...where, targetScope: "college", publishDate: { lte: new Date() } };
  if (user.role !== "student") return where;
  const student = await prisma.student.findFirst({
    where: { tenantId, userId: String(user._id) },
    select: { branchId: true, year: true, semester: true },
  });
  const audience = [{ targetScope: "college" }];
  if (student) {
    const { branchId, year, semester } = student;
    audience.push(
      { targetScope: "branch", branchId },
      { targetScope: "year", branchId, year },
      { targetScope: "semester", branchId, year, semester }
    );
  }
  return { ...where, AND: [{ OR: audience }] };
}

const legacyId = (row) => row && { ...row, _id: row.id };
const noticeShape = (row) => ({
  ...legacyId(row),
  department: legacyId(row.department),
  branch: legacyId(row.branch),
  createdBy: legacyId(row.createdBy),
});

async function recentAuthorNotices(prisma, tenantId, createdById) {
  const rows = await prisma.notice.findMany({
    where: { tenantId, createdById },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
  return rows.map(noticeShape);
}

module.exports = { liveNotices, visibleNotices, noticeShape, recentAuthorNotices };
