const { effectiveWorkspaces } = require("./workspaceGrants");
const { staffRoles } = require("../../../middleware/staffAccess");
const { fail } = require("../../operations/services/operations");

const workspaces = ["principal", "vice_principal"];
const permissions = ["academics", "attendance", "workload", "fees", "calendar", "payroll_review", "result_review", "leave_review", "grievances", "recruitment", "appraisals", "meetings_tasks", "budgets", "accreditation", "settlements", "employment_terms"];

async function leadershipAccess(req) {
  const { workspace } = req.params;
  if (!workspaces.includes(workspace)) throw fail(404, "Unknown leadership workspace");
  if (req.impersonatedBy || !staffRoles.includes(req.user.role)) throw fail(403, "Leadership workspace access is required");
  const { tenantId, id: userId } = req.user;
  const grant = (await effectiveWorkspaces(tenantId, userId)).get(workspace);
  if (!grant) throw fail(403, "Leadership workspace access is required");
  return [...grant];
}

module.exports = { workspaces, permissions, leadershipAccess };
