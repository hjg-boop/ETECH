const prisma = require("../../../services/db/prisma");
const { today } = require("./campusWorkflow");

async function sendCampusReminders(asOf = today()) {
  const date = asOf.toISOString().slice(0, 10);
  return prisma.$executeRaw`
    WITH cutoff AS (
      SELECT ${date}::date AS today
    ), employment_due AS (
      SELECT e.id, e."tenantId", 'contract' AS kind, e."endsOn" AS due
      FROM employment_actions e
      JOIN users employee ON employee.id = e."userId" AND employee."tenantId" = e."tenantId" AND employee.status = 'active'
      WHERE e.status = 'approved' AND e.kind IN ('initial','renewal') AND e."endsOn" IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM employment_actions n WHERE n."tenantId" = e."tenantId"
          AND n."userId" = e."userId" AND n."previousId" = e.id AND n.kind = 'renewal' AND n.status = 'approved')
      UNION ALL
      SELECT e.id, e."tenantId", 'probation', COALESCE(p."probationUntil", e."probationUntil")
      FROM employment_actions e
      JOIN users employee ON employee.id = e."userId" AND employee."tenantId" = e."tenantId" AND employee.status = 'active'
      LEFT JOIN LATERAL (
        SELECT r.outcome, r."probationUntil" FROM employment_actions r
        WHERE r."tenantId" = e."tenantId" AND r."userId" = e."userId" AND r."previousId" = e.id
          AND r.kind = 'probation' AND r.status = 'approved'
        ORDER BY r."reviewedAt" DESC, r."createdAt" DESC, r.id DESC LIMIT 1
      ) p ON true
      WHERE e.kind = 'initial' AND e.status = 'approved' AND COALESCE(p.outcome, 'extended') = 'extended'
    ), reminders AS (
      SELECT g.id, g."tenantId", 'accreditation' AS kind, g.payload->>'expiresOn' AS due,
        CASE WHEN g.payload->>'expiresOn' < c.today::text THEN 'overdue' ELSE 'upcoming' END AS phase
      FROM governance_records g CROSS JOIN cutoff c
      WHERE g.kind = 'accreditation' AND g.state = 'verified'
        AND g.payload->>'expiresOn' BETWEEN (c.today - 30)::text AND (c.today + 30)::text
      UNION ALL
      SELECT e.id, e."tenantId", e.kind, e.due::text,
        CASE WHEN e.due < c.today THEN 'overdue' ELSE 'upcoming' END
      FROM employment_due e CROSS JOIN cutoff c
      WHERE e.due BETWEEN c.today - 30 AND c.today + 30
    )
    INSERT INTO notifications (id, "tenantId", "userId", title, message, type, link, "updatedAt")
    SELECT LEFT(MD5(CONCAT_WS('/', 'campus-reminder', r."tenantId", u.id, r.id, r.kind, r.due, r.phase)), 24),
      r."tenantId", u.id,
      CASE r.kind WHEN 'accreditation' THEN 'Accreditation evidence expiry'
        WHEN 'probation' THEN 'Probation review due' ELSE 'Contract renewal due' END,
      CASE WHEN r.phase = 'overdue' THEN 'Review overdue since ' ELSE 'Review due by ' END || r.due,
      CASE r.kind WHEN 'accreditation' THEN 'accreditation' ELSE 'employment_reminder' END,
      CASE r.kind WHEN 'accreditation' THEN '/admin/governance' ELSE '/staff/employment-terms' END,
      NOW()
    FROM reminders r
    JOIN tenants t ON t.id = r."tenantId" AND t.status IN ('active', 'trialing')
    JOIN users u ON u."tenantId" = r."tenantId" AND u.role = 'admin' AND u.status = 'active'
    ON CONFLICT (id) DO NOTHING
  `;
}

function startCampusReminders(server) {
  let running = false;
  async function run() {
    if (running) return;
    running = true;
    try { await sendCampusReminders(); }
    catch (error) { console.error("Campus reminder job failed:", error.code || error.name); }
    finally { running = false; }
  }
  const timer = setInterval(run, 60 * 60 * 1000);
  timer.unref();
  server.once("listening", run);
  server.once("close", () => clearInterval(timer));
}

module.exports = { sendCampusReminders, startCampusReminders };
