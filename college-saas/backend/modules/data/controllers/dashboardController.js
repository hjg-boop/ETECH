const {programWhere}=require("../../../utils/programFilter");
const {accountFunding,paise,rupees}=require("../../finance/services/scholarshipAllocation");
const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { fail, tenantOf, reply } = require("../../operations/services/operations");
const { currentAcademicYear } = require("../../academics/services/academicYear");
const { bucketWeeks, lastMonths } = require("../../../utils/insights");

const getAdminStats = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const where = { tenantId };
  const academicYear = await currentAcademicYear(tenantId);
  const [totalStudents, totalFaculty, totalDepartments, totalBranches, totalActiveSubjects, totalHods, totalSections, accounts, activeStudents, activeStaff, weeklyAttendance] =
    await prisma.$transaction([
      prisma.student.count({ where:programWhere(where,req) }), prisma.faculty.count({ where }), prisma.department.count({ where }),
      prisma.branch.count({ where:programWhere(where,req,"") }), prisma.subject.count({ where:programWhere(where,req) }), prisma.user.count({ where: { ...where, role: "hod" } }),
      prisma.section.count({ where:programWhere(where,req) }),
      prisma.studentFeeAccount.findMany({ where:programWhere({ ...where, academicYear },req,"student.branch"), select: { totalAmount:true,paidAmount:true,scholarships:{select:{receivedAmount:true}} } }),
      prisma.student.count({ where:programWhere({ ...where, studentStatus: "active" },req) }),
      prisma.user.count({ where: { ...where, status: "active", role: { in: ["admin", "hod", "faculty", "accountant", "staff"] } } }),
      prisma.$queryRaw`
        WITH current_week AS (
          SELECT date_trunc('week', now() AT TIME ZONE 'Asia/Kolkata')::date AS monday
        ), weeks AS (
          SELECT generate_series(monday - 35, monday, interval '1 week')::date AS start_date
          FROM current_week
        ), counts AS (
          SELECT date_trunc('week', a.date)::date AS start_date,
                 count(*) FILTER (WHERE rec->>'status' IN ('present','late'))::int AS present,
                 count(*)::int AS total
          FROM attendance_sessions a
          CROSS JOIN current_week
          CROSS JOIN LATERAL jsonb_array_elements(a.records) AS rec
          WHERE a."tenantId" = ${tenantId} AND a.date BETWEEN monday - 35 AND monday + 6
            AND rec->>'status' IN ('present', 'late','absent')
            AND NOT EXISTS(SELECT 1 FROM attendance_opening_balances ob WHERE ob."tenantId"=a."tenantId" AND ob."studentId"=rec->>'student' AND ob."subjectId"=a."subjectId" AND ob.year=a.year AND ob.semester=a.semester AND a.date<=ob."rangeEnd" AND (ob."rangeStart" IS NULL OR a.date>=ob."rangeStart"))
          GROUP BY 1
        ), opening AS (
          SELECT weeks.start_date, COALESCE(SUM(ob."classesAttended"),0)::int AS present, COALESCE(SUM(ob."classesHeld"),0)::int AS total
          FROM weeks JOIN attendance_opening_balances ob ON ob."tenantId"=${tenantId} AND ob."rangeStart">=weeks.start_date AND ob."rangeEnd"<weeks.start_date+7 GROUP BY weeks.start_date
        )
        SELECT to_char(weeks.start_date, 'YYYY-MM-DD') AS week,
               COALESCE(counts.present, 0)+COALESCE(opening.present,0) AS present, COALESCE(counts.total, 0)+COALESCE(opening.total,0) AS total
        FROM weeks LEFT JOIN counts USING (start_date) LEFT JOIN opening USING(start_date) ORDER BY weeks.start_date
      `,
    ]);
  const totalExpected = rupees(accounts.reduce((sum,a)=>sum+paise(a.totalAmount),0));
  const totalCollected = rupees(accounts.reduce((sum,a)=>sum+paise(a.paidAmount),0));
  const openingAttendance=await prisma.attendanceOpeningBalance.aggregate({where:{tenantId},_sum:{classesHeld:true,classesAttended:true}});
  reply(res, "Stats fetched", {
    openingAttendance:{held:openingAttendance._sum.classesHeld||0,attended:openingAttendance._sum.classesAttended||0},totalStudents, totalFaculty, totalDepartments, totalBranches, totalActiveSubjects, totalHods, totalSections,
    fees: { academicYear, totalCollected, totalPending: rupees(accounts.reduce((sum,a)=>sum+paise(accountFunding(a).balance),0)), totalExpected },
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

const getStudentSuccessRadar = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const attendanceThreshold = Math.min(100, Math.max(0, Number(req.query.attendanceThreshold) || 75));
  const marksThreshold = Math.min(100, Math.max(0, Number(req.query.marksThreshold) || 50));
  const departmentId = req.user.role === "hod" ? String(req.user.departmentId || "") : null;
  if (req.user.role === "hod" && !departmentId) throw fail(403, "Your account has no department assigned");

  const [students, attendance, marks] = await prisma.$transaction([
    prisma.student.findMany({
      where: { tenantId, studentStatus: "active", ...(departmentId ? { branch: { departmentId } } : {}) },
      select: { id: true, rollNumber: true, year: true, semester: true, section: true,
        user: { select: { name: true, email: true, phone: true } },
        branch: { select: { name: true, code: true, departmentId: true } } },
      orderBy: [{ branch: { name: "asc" } }, { rollNumber: "asc" }],
    }),
    prisma.$queryRaw`
      SELECT s.id AS "studentId",
        COUNT(*) FILTER (WHERE lower(COALESCE(rec->>'status', '')) IN ('present','late'))::int + COALESCE((SELECT SUM(ob."classesAttended") FROM attendance_opening_balances ob WHERE ob."tenantId"=s."tenantId" AND ob."studentId"=s.id AND ob.year=s.year AND ob.semester=s.semester),0)::int AS present,
        COUNT(*) FILTER (WHERE lower(COALESCE(rec->>'status', '')) = 'absent')::int + COALESCE((SELECT SUM(ob."classesHeld"-ob."classesAttended") FROM attendance_opening_balances ob WHERE ob."tenantId"=s."tenantId" AND ob."studentId"=s.id AND ob.year=s.year AND ob.semester=s.semester),0)::int AS absent
      FROM students s
      JOIN branches b ON b.id = s."branchId" AND b."tenantId" = s."tenantId"
      LEFT JOIN attendance_sessions a ON a."tenantId" = s."tenantId" AND a."branchId" = s."branchId"
        AND a.year = s.year AND a.semester = s.semester AND a.section = s.section
      LEFT JOIN LATERAL jsonb_array_elements(COALESCE(a.records, '[]'::jsonb)) rec
        ON (rec->>'student' = s.id OR rec->>'rollNumber' = s."rollNumber") AND NOT EXISTS(SELECT 1 FROM attendance_opening_balances ob WHERE ob."tenantId"=s."tenantId" AND ob."studentId"=s.id AND ob."subjectId"=a."subjectId" AND ob.year=a.year AND ob.semester=a.semester AND a.date<=ob."rangeEnd" AND (ob."rangeStart" IS NULL OR a.date>=ob."rangeStart"))
      WHERE s."tenantId" = ${tenantId} AND s."studentStatus" = 'active'
        AND (CAST(${departmentId} AS text) IS NULL OR b."departmentId" = ${departmentId})
      GROUP BY s.id
    `,
    prisma.$queryRaw`
      SELECT m."studentId", AVG(m.total / NULLIF(m."maxMarks", 0) * 100)::float AS "averageMarks",
        COUNT(*)::int AS "publishedSubjects"
      FROM marks m
      JOIN students s ON s.id = m."studentId" AND s."tenantId" = m."tenantId"
      JOIN branches b ON b.id = s."branchId" AND b."tenantId" = s."tenantId"
      WHERE m."tenantId" = ${tenantId} AND m.status = 'published'
        AND s."studentStatus" = 'active' AND m.semester = s.semester
        AND (CAST(${departmentId} AS text) IS NULL OR b."departmentId" = ${departmentId})
      GROUP BY m."studentId"
    `,
  ]);

  const attendanceByStudent = new Map(attendance.map((row) => [row.studentId, row]));
  const marksByStudent = new Map(marks.map((row) => [row.studentId, row]));
  const rows = students.map((student) => {
    const a = attendanceByStudent.get(student.id);
    const present = Number(a?.present || 0);
    const absent = Number(a?.absent || 0);
    const marked = present + absent;
    const attendancePercent = marked ? Math.round((present / marked) * 1000) / 10 : null;
    const m = marksByStudent.get(student.id);
    const averageMarks = m ? Math.round(Number(m.averageMarks) * 10) / 10 : null;
    const reasons = [];
    if (attendancePercent !== null && attendancePercent < attendanceThreshold) reasons.push("Low attendance");
    if (averageMarks !== null && averageMarks < marksThreshold) reasons.push("Low published marks");
    return { id: student.id, name: student.user.name, email: student.user.email, phone: student.user.phone,
      rollNumber: student.rollNumber, branch: student.branch.name, branchCode: student.branch.code,
      year: student.year, semester: student.semester, section: student.section,
      attendancePercent, presentClasses: present, markedClasses: marked, averageMarks,
      publishedSubjects: Number(m?.publishedSubjects || 0), reasons };
  }).filter((student) => student.reasons.length > 0);

  rows.sort((a, b) => a.reasons.length !== b.reasons.length
    ? b.reasons.length - a.reasons.length
    : (a.attendancePercent ?? 100) - (b.attendancePercent ?? 100));
  reply(res, "Student success radar", {
    thresholds: { attendancePercent: attendanceThreshold, marksPercent: marksThreshold },
    activeStudents: students.length, studentsNeedingSupport: rows.length,
    attendanceOnly: rows.filter((s) => s.reasons.includes("Low attendance") && !s.reasons.includes("Low published marks")).length,
    academicsOnly: rows.filter((s) => s.reasons.includes("Low published marks") && !s.reasons.includes("Low attendance")).length,
    multipleSignals: rows.filter((s) => s.reasons.length > 1).length,
    students: rows,
  });
});

const getDataHealth = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const academicYear = await currentAcademicYear(tenantId);
  const issues = await prisma.$queryRaw`
    WITH issue_rows AS (
      SELECT 'student_email_missing'::text AS code, 'Student email missing'::text AS issue,
        s.id AS "recordId", s."rollNumber" AS identifier, u.name,
        'Add a valid email so the student can receive account and academic updates.'::text AS guidance,
        '/admin/students'::text AS "fixPath"
      FROM students s JOIN users u ON u.id = s."userId" AND u."tenantId" = s."tenantId"
      WHERE s."tenantId" = ${tenantId} AND s."studentStatus" = 'active'
        AND btrim(COALESCE(u.email, '')) = ''
      UNION ALL
      SELECT 'student_phone_missing', 'Student phone missing', s.id, s."rollNumber", u.name,
        'Add a reachable phone number for urgent college communication.', '/admin/students'
      FROM students s JOIN users u ON u.id = s."userId" AND u."tenantId" = s."tenantId"
      WHERE s."tenantId" = ${tenantId} AND s."studentStatus" = 'active'
        AND btrim(COALESCE(u.phone, '')) = ''
      UNION ALL
      SELECT 'guardian_phone_missing', 'Parent or guardian phone missing', s.id, s."rollNumber", u.name,
        'Add the parent or guardian phone if the college uses family updates.', '/admin/students'
      FROM students s JOIN users u ON u.id = s."userId" AND u."tenantId" = s."tenantId"
      WHERE s."tenantId" = ${tenantId} AND s."studentStatus" = 'active'
        AND btrim(COALESCE(s."parentPhone", '')) = ''
      UNION ALL
      SELECT 'student_fee_account_missing', 'Fee account missing', s.id, s."rollNumber", u.name,
        'Create a fee account for the current academic year before collection and dues reporting.', '/admin/fees'
      FROM students s JOIN users u ON u.id = s."userId" AND u."tenantId" = s."tenantId"
      WHERE s."tenantId" = ${tenantId} AND s."studentStatus" = 'active'
        AND NOT EXISTS (SELECT 1 FROM student_fee_accounts fa
          WHERE fa."tenantId" = s."tenantId" AND fa."studentId" = s.id AND fa."academicYear" = ${academicYear})
      UNION ALL
      SELECT 'faculty_phone_missing', 'Faculty phone missing', f.id, f."employeeId", u.name,
        'Add a reachable staff number for timetable changes and urgent campus communication.', '/admin/faculty'
      FROM faculties f JOIN users u ON u.id = f."userId" AND u."tenantId" = f."tenantId"
      WHERE f."tenantId" = ${tenantId} AND u.status = 'active'
        AND btrim(COALESCE(u.phone, '')) = ''
    )
    SELECT code, issue, "recordId", identifier, name, guidance, "fixPath",
      COUNT(*) OVER (PARTITION BY code)::int AS "issueCount"
    FROM issue_rows ORDER BY code, name LIMIT 1000
  `;
  const summary = {};
  for (const row of issues) summary[row.code] = Number(row.issueCount);
  reply(res, "Data health report", {
    academicYear, issueCount: Object.values(summary).reduce((sum, count) => sum + count, 0),
    displayedIssues: issues.length, truncated: issues.length >= 1000, summary, issues,
  });
});

const getInsights = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const now = new Date();
  const months = lastMonths(now, 6);
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const enquiryStart = new Date(now.getTime() - 8 * 7 * 86400000);
  const [byBranch, branches, statuses, recent, payments, due] = await prisma.$transaction([
    prisma.student.groupBy({ by: ["branchId"], where: programWhere({ tenantId, studentStatus: "active" },req), _count: { _all: true } }),
    prisma.branch.findMany({ where:programWhere({tenantId},req,""), select: { id:true,name:true,code:true,programType:true } }),
    prisma.admissionEnquiry.groupBy({ by: ["status"], where: { tenantId }, _count: { _all: true } }),
    prisma.admissionEnquiry.findMany({ where: { tenantId, createdAt: { gte: enquiryStart } }, select: { createdAt: true }, take: 5000, orderBy: { createdAt: "desc" } }),
    prisma.$queryRaw`
      SELECT to_char("paymentDate", 'YYYY-MM') AS month, SUM(amount) AS total, COUNT(*)::int AS count
      FROM payments WHERE "tenantId" = ${tenantId} AND "paymentDate" >= ${since} GROUP BY 1
    `,
    prisma.$queryRaw`
      SELECT COALESCE(SUM(due), 0) AS total, COUNT(*)::int AS count FROM (
        SELECT SUM(GREATEST(0, a."totalAmount" - a."paidAmount" - COALESCE((SELECT SUM(sa."receivedAmount") FROM scholarship_awards sa WHERE sa."tenantId"=a."tenantId" AND sa."accountId"=a.id), 0))) AS due
        FROM student_fee_accounts a
        JOIN students s ON s.id = a."studentId" AND s."tenantId" = a."tenantId"
        WHERE a."tenantId" = ${tenantId} AND s."studentStatus" = 'active'
        GROUP BY a."studentId" HAVING SUM(GREATEST(0, a."totalAmount" - a."paidAmount" - COALESCE((SELECT SUM(sa."receivedAmount") FROM scholarship_awards sa WHERE sa."tenantId"=a."tenantId" AND sa."accountId"=a.id), 0))) > 0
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

module.exports = { getAdminStats, getHodStats, getAccountantStats, getInsights, getStudentSuccessRadar, getDataHealth };
