const { serializable, fail } = require("../../operations/services/operations");
const { newId } = require("../../../services/db/id");

// Children before referenced records. The root deletion cascades simple tenant-owned data.
const order = [
  "staffProfileChange","staffPersonalProfile","facultyPayslip",
  "onlineOrder", "payment", "feeAccountHead", "studentFeeAccount", "feeHead", "libraryIssue", "hostelComplaint",
  "hostelOccupancy", "hostelRoom", "hostel", "transportAllocation", "bus",
  "parentChild", "notification", "notice", "document", "assignmentSubmission", "assignment",
  "onlineExamSubmission", "onlineExam", "certificate", "mark", "midResult", "exam", "attendanceLateEvent", "attendanceDayNotice", "attendanceSession", "attendanceOpeningBalance","attendanceImportBatch", "timetableSlot",
  "facultyAssignment", "section", "subject", "student", "faculty", "user", "branch", "department",
];

const sourceNames = { attendanceSession: "Attendance", mark: "Marks" };

async function deleteTenant(tenantId, confirmSlug, operatorEmail) {
  return serializable(async (tx) => {
    const [tenant] = await tx.$queryRaw`SELECT id, slug, name, status FROM tenants WHERE id = ${tenantId} FOR UPDATE`;
    if (!tenant) throw fail(404, "Tenant not found");
    if (confirmSlug !== tenant.slug) throw fail(400, "Type the college's address exactly to confirm deletion.");
    if (tenant.status !== "suspended") throw fail(409, "Suspend the college first. Only suspended colleges can be deleted.");
    const removed = {};
    for (const table of order) {
      const result = await tx[table].deleteMany({ where: { tenantId } });
      if (result.count) {
        const name = sourceNames[table] || table[0].toUpperCase() + table.slice(1);
        removed[name] = result.count;
      }
    }
    const [archive] = await tx.$queryRaw`SELECT to_regclass('historical_import_records')::text AS name`;
    if (archive.name) {
      const archived = await tx.$executeRaw`DELETE FROM historical_import_records
        WHERE tenant_id = ${tenantId} OR (source_model = 'Tenant' AND source_id = ${tenantId})
        OR (source_model = 'BillingEvent' AND payload->>'tenantId' = ${tenantId})`;
      if (archived) removed.archivedRecords = archived;
    }
    await tx.tenant.delete({ where: { id: tenantId } });
    await tx.platformAudit.create({ data: {
      id: newId(), admin: operatorEmail, action: "tenant:deleted", tenantId, tenantSlug: tenant.slug,
      tenantName: tenant.name, detail: { removed },
    } });
    return { tenant, removed };
  });
}

module.exports = { deleteTenant };
