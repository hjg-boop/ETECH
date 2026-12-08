const { PrismaClient } = require("@prisma/client");

async function verify() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL to the isolated restore database");
  const db = new PrismaClient();
  try {
    const expected = require("../package.json").name;
    const migrations = require("node:fs").readdirSync(require("node:path").join(__dirname, "../prisma/migrations"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    const [applied, [totals]] = await db.$transaction([
      db.$queryRaw`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
      db.$queryRaw`
        SELECT (SELECT count(*)::text FROM tenants) AS colleges,
               (SELECT count(*)::text FROM users) AS users,
               (SELECT count(*)::text FROM students) AS students,
               (SELECT count(*)::text FROM student_promotions) AS student_promotions,
               (SELECT count(*)::text FROM payments) AS payments,
               (SELECT count(*)::text FROM faculty_payslips) AS payslips,
               (SELECT count(*)::text FROM employment_actions) AS employment_actions,
               (SELECT count(*)::text FROM payroll_filings) AS payroll_filings,
               (SELECT count(*)::text FROM timetable_drafts) AS timetable_drafts,
               (SELECT count(*)::text FROM timetable_publications) AS timetable_publications,
               (SELECT count(*)::text FROM library_reservations) AS library_reservations,
               (SELECT count(*)::text FROM library_copies) AS library_copies,
               (SELECT count(*)::text FROM academic_duties) AS academic_duties
      `,
    ], { isolationLevel: "RepeatableRead" });
    const found = new Set(applied.map((row) => row.migration_name));
    const missing = migrations.filter((name) => !found.has(name));
    if (missing.length) throw new Error(`Missing release migrations: ${missing.join(", ")}`);
    console.log(JSON.stringify({ application: expected, appliedMigrations: found.size, rowCounts: totals }, null, 2));
  } finally {
    await db.$disconnect();
  }
}
verify().catch((error) => {
  console.error(error.code ? `Restore verification failed: ${error.code}` : error.message);
  process.exitCode = 1;
});
