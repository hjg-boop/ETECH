const asyncHandler = require("express-async-handler");
const prisma = require("../../services/db/prisma");
const { fail, tenantOf, reply } = require("../../services/postgres/operations");
const { currentAcademicYear } = require("../../services/postgres/academicYear");
const { bucketWeeks, lastMonths } = require("../../utils/insights");

const getAdminStats = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const where = { tenantId };
  const academicYear = await currentAcademicYear(tenantId);
  const [totalStudents, totalFaculty, totalDepartments, totalBranches, totalActiveSubjects, totalHods, totalSections, accounts, activeStudents, activeStaff, weeklyAttendance] =
    await prisma.$transaction([
      prisma.student.count({ where }), prisma.faculty.count({ where }), prisma.department.count({ where }),
      prisma.branch.count({ where }), prisma.subject.count({ where }), prisma.user.count({ where: { ...where, role: "hod" } }),
      prisma.section.count({ where }),
      prisma.studentFeeAccount.aggregate({ where: { ...where, academicYear }, _sum: { totalAmount: true, paidAmount: true } }),
      prisma.student.count({ where: { ...where, studentStatus: "active" } }),
      prisma.user.count({ where: { ...where, status: "active", role: { in: ["admin", "hod", "faculty", "accountant", "staff"] } } }),
      prisma.$queryRaw`
        WITH current_week AS (
          SELECT date_trunc('week', now() AT TIME ZONE 'Asia/Kolkata')::date AS monday
        ), weeks AS (
          SELECT generate_series(monday - 35, monday, interval '1 week')::date AS start_date
          FROM current_week
        ), counts AS (
          SELECT date_trunc('week', a.date)::date AS start_date,
                 count(*) FILTER (WHERE rec->>'status' = 'present')::int AS present,
                 count(*)::int AS total
          FROM attendance_sessions a
          CROSS JOIN current_week
          CROSS JOIN LATERAL jsonb_array_elements(a.records) AS rec
          WHERE a."tenantId" = ${tenantId} AND a.date BETWEEN monday - 35 AND monday + 6
            AND rec->>'status' IN ('present', 'absent')
          GROUP BY 1
        )
        SELECT to_char(weeks.start_date, 'YYYY-MM-DD') AS week,
               COALESCE(counts.present, 0) AS present, COALESCE(counts.total, 0) AS total
        FROM weeks LEFT JOIN counts USING (start_date) ORDER BY weeks.start_date
      `,
    ]);
  const totalExpected = Number(accounts._sum.totalAmount || 0);
  const totalCollected = Number(accounts._sum.paidAmount || 0);
  reply(res, "Stats fetched", {
    totalStudents, totalFaculty, totalDepartments, totalBranches, totalActiveSubjects, totalHods, totalSections,
    fees: { academicYear, totalCollected, totalPending: totalExpected - totalCollected, totalExpected },
    activeStudents, activeStaff, weeklyAttendance,
  });
});

const getHodStats = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const departmentId = req.user.departmentId;
  if (!departmentId) throw fail(403, "Your account has no department assigned");
  const [totalStudents, totalFaculty, totalSubjects, totalSections] = await prisma.$transaction([
    prisma.student.count({ where: { tenantId, branch: { departmentId } } }),
    prisma.faculty.count({ where: { tenantId, departmentId } }),
    prisma.subject.count({ where: { tenantId, departmentId } }),
    prisma.section.count({ where: { tenantId, branch: { departmentId } } }),
  ]);
  reply(res, "Stats fetched", { totalStudents, totalFaculty, totalSubjects, totalSections });
});

const getAccountantStats = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const academicYear = await currentAcademicYear(tenantId);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const [receiptsToday, totalStudents, hostelStudents, transportStudents] = await prisma.$transaction([
    prisma.payment.count({ where: { tenantId, paymentDate: { gte: start, lt: end } } }),
    prisma.student.count({ where: { tenantId } }),
    prisma.studentFeeAccount.count({ where: { tenantId, academicYear, hostelOpted: true } }),
    prisma.studentFeeAccount.count({ where: { tenantId, academicYear, transportOpted: true } }),
  ]);
  reply(res, "Stats fetched", { academicYear, receiptsToday, totalStudents, hostelStudents, transportStudents });
});

const getInsights = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const now = new Date();
  const months = lastMonths(now, 6);
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const enquiryStart = new Date(now.getTime() - 8 * 7 * 86400000);
  const [byBranch, branches, statuses, recent, payments, due] = await prisma.$transaction([
    prisma.student.groupBy({ by: ["branchId"], where: { tenantId, studentStatus: "active" }, _count: { _all: true } }),
    prisma.branch.findMany({ where: { tenantId }, select: { id: true, name: true, code: true } }),
    prisma.admissionEnquiry.groupBy({ by: ["status"], where: { tenantId }, _count: { _all: true } }),
    prisma.admissionEnquiry.findMany({ where: { tenantId, createdAt: { gte: enquiryStart } }, select: { createdAt: true }, take: 5000, orderBy: { createdAt: "desc" } }),
    prisma.$queryRaw`
      SELECT to_char("paymentDate", 'YYYY-MM') AS month, SUM(amount) AS total, COUNT(*)::int AS count
      FROM payments WHERE "tenantId" = ${tenantId} AND "paymentDate" >= ${since} GROUP BY 1
    `,
    prisma.$queryRaw`
      SELECT COALESCE(SUM(due), 0) AS total, COUNT(*)::int AS count FROM (
        SELECT SUM(a."totalAmount" - a."paidAmount") AS due
        FROM student_fee_accounts a
        JOIN students s ON s.id = a."studentId" AND s."tenantId" = a."tenantId"
        WHERE a."tenantId" = ${tenantId} AND s."studentStatus" = 'active'
        GROUP BY a."studentId" HAVING SUM(a."totalAmount" - a."paidAmount") > 0
      ) outstanding
    `,
  ]);
  const branchById = new Map(branches.map((row) => [row.id, row]));
  const students = byBranch.map((row) => {
    const branch = branchById.get(row.branchId);
    return { name: branch?.name || "Unassigned", code: branch?.code || "-", count: row._count._all };
  }).sort((a, b) => b.count - a.count);
  const byMonth = new Map(payments.map((row) => [row.month, row]));
  const monthly = months.map((month) => ({ month, total: Number(byMonth.get(month)?.total || 0), count: byMonth.get(month)?.count || 0 }));
  reply(res, "Insights", {
    students: { total: students.reduce((sum, row) => sum + row.count, 0), byBranch: students },
    enquiries: { byStatus: Object.fromEntries(statuses.map((row) => [row.status, row._count._all])),
      weekly: bucketWeeks(recent.map((row) => row.createdAt), now, 8) },
    fees: { monthly, collectedLast6Months: monthly.reduce((sum, row) => sum + row.total, 0),
      totalDue: Number(due[0].total), studentsWithDues: due[0].count },
  });
});

module.exports = { getAdminStats, getHodStats, getAccountantStats, getInsights };
