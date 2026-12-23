const prisma = require("../../../services/db/prisma");
const { currentAcademicYear } = require("../../academics/services/academicYear");

function collegeToday() {
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
  return new Date(`${date}T00:00:00.000Z`);
}

const daysFrom = (day, days) => new Date(day.getTime() + days * 86400000);

async function academics(tenantId) {
  return prisma.$queryRaw`
    SELECT d.id, d.name, d.code, COALESCE(s.total, 0)::int AS students,
      COALESCE(m.total, 0)::int AS "marksCount", m.average AS "averagePercent"
    FROM departments d
    LEFT JOIN (
      SELECT b."departmentId", COUNT(*) AS total FROM students s
      JOIN branches b ON b.id = s."branchId" AND b."tenantId" = s."tenantId"
      WHERE s."tenantId" = ${tenantId} AND s."studentStatus" = 'active' GROUP BY b."departmentId"
    ) s ON s."departmentId" = d.id
    LEFT JOIN (
      SELECT b."departmentId", COUNT(*) AS total, AVG(100.0 * m.total / NULLIF(m."maxMarks", 0)) AS average
      FROM marks m JOIN students s ON s.id = m."studentId" AND s."tenantId" = m."tenantId"
      JOIN branches b ON b.id = s."branchId" AND b."tenantId" = s."tenantId"
      WHERE m."tenantId" = ${tenantId} AND s."studentStatus" = 'active' AND m."maxMarks" > 0
      GROUP BY b."departmentId"
    ) m ON m."departmentId" = d.id
    WHERE d."tenantId" = ${tenantId} ORDER BY d.name, d.code
  `;
}

async function attendance(tenantId) {
  const today = collegeToday();
  const since = daysFrom(today, -29);
  const until = daysFrom(today, 1);
  const departments = await prisma.$queryRaw`
    SELECT d.id, d.name, d.code, COUNT(DISTINCT a.id)::int AS sessions,
      COUNT(*) FILTER (WHERE entry->>'status' IN ('present','late'))::int AS present,
      COUNT(*) FILTER (WHERE entry->>'status' = 'absent')::int AS absent
    FROM departments d
    LEFT JOIN branches b ON b."departmentId" = d.id AND b."tenantId" = d."tenantId"
    LEFT JOIN attendance_sessions a ON a."branchId" = b.id AND a."tenantId" = b."tenantId"
      AND a.date >= ${since}::date AND a.date < ${until}::date
    LEFT JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(a.records) = 'array' THEN a.records ELSE '[]'::jsonb END) entry ON NOT EXISTS(SELECT 1 FROM attendance_opening_balances ob WHERE ob."tenantId"=a."tenantId" AND ob."studentId"=entry->>'student' AND ob."subjectId"=a."subjectId" AND ob.year=a.year AND ob.semester=a.semester AND a.date<=ob."rangeEnd" AND (ob."rangeStart" IS NULL OR a.date>=ob."rangeStart"))
    WHERE d."tenantId" = ${tenantId} GROUP BY d.id, d.name, d.code ORDER BY d.name, d.code
  `;
  const balances=await prisma.attendanceOpeningBalance.findMany({where:{tenantId},select:{classesHeld:true,classesAttended:true,rangeStart:true,rangeEnd:true,subject:{select:{departmentId:true}}}});
  const byDepartment=new Map(departments.map(d=>[d.id,d]));
  for(const d of departments){d.openingHeld=0;d.openingAttended=0;d.excludedOpeningHeld=0;d.excludedOpeningAttended=0;}
  for(const b of balances){
    const d=byDepartment.get(b.subject.departmentId);if(!d)continue;
    if(b.rangeStart&&b.rangeStart.toISOString().slice(0,10)>=since&&b.rangeEnd.toISOString().slice(0,10)<=today){d.present+=b.classesAttended;d.absent+=b.classesHeld-b.classesAttended;d.openingHeld+=b.classesHeld;d.openingAttended+=b.classesAttended;}
    else{d.excludedOpeningHeld+=b.classesHeld;d.excludedOpeningAttended+=b.classesAttended;}
  }
  return { since, through: today, departments };
}

async function workload(tenantId) {
  const rows = await prisma.faculty.findMany({
    where: { tenantId, user: { status: "active" } },
    orderBy: [{ department: { name: "asc" } }, { user: { name: "asc" } }],
    select: { id: true, employeeId: true, user: { select: { name: true } }, department: { select: { name: true } },
      _count: { select: { assignments: true, timetableSlots: true } } },
  });
  return rows.map(({ id, employeeId, user, department, _count }) => ({
    id, employeeId, name: user.name, department: department.name, allocations: _count.assignments, weeklyPeriods: _count.timetableSlots,
  }));
}

async function fees(tenantId) {
  const academicYear = await currentAcademicYear(tenantId);
  const [totals] = await prisma.$queryRaw`
    SELECT COALESCE(SUM("totalAmount"), 0) AS billed, COALESCE(SUM("paidAmount"), 0) AS collected,
      COALESCE(SUM(GREATEST("totalAmount" - "paidAmount", 0)), 0) AS pending,
      COUNT(*) FILTER (WHERE "totalAmount" > "paidAmount")::int AS accountsWithBalance
    FROM student_fee_accounts WHERE "tenantId" = ${tenantId} AND "academicYear" = ${academicYear}
  `;
  return { academicYear, ...totals };
}

async function calendar(tenantId) {
  const today = collegeToday();
  const until = daysFrom(today, 30);
  const [years, exams, notices] = await prisma.$transaction([
    prisma.academicYear.findMany({ where: { tenantId }, orderBy: [{ isCurrent: "desc" }, { label: "desc" }], take: 5,
      select: { id: true, label: true, startDate: true, endDate: true, isCurrent: true } }),
    prisma.exam.findMany({ where: { tenantId, date: { gte: today, lt: until } }, orderBy: [{ date: "asc" }, { time: "asc" }], take: 50,
      select: { id: true, name: true, date: true, time: true, room: true, branch: { select: { code: true } } } }),
    prisma.notice.findMany({ where: { tenantId, targetScope: "college", publishDate: { lte: new Date() },
      OR: [{ expiryDate: null }, { expiryDate: { gte: new Date() } }] }, orderBy: { publishDate: "desc" }, take: 10,
      select: { id: true, title: true, description: true, publishDate: true } }),
  ]);
  return { years, exams, notices };
}

module.exports = { academics, attendance, workload, fees, calendar };
