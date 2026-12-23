const asyncHandler = require("express-async-handler");
const { effectiveWorkspaces } = require("../modules/workforce/services/workspaceGrants");
const { fail } = require("../modules/operations/services/operations");

const staffRoles = ["faculty", "hod", "accountant", "staff"];

function staffAccess(workspace) {
  return asyncHandler(async (req, res, next) => {
    const { id: userId, tenantId, role } = req.user;
    if (role === "admin") return next();
    if (staffRoles.includes(role) && !req.impersonatedBy) {
      if ((await effectiveWorkspaces(tenantId, userId)).has(workspace)) return next();
    }
    throw fail(403, "Access to this workspace is required");
  });
}

module.exports = { staffAccess, staffRoles };
