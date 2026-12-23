const prisma = require("../../../services/db/prisma");

async function effectiveWorkspaces(tenantId, userId) {
  const [direct, inherited] = await prisma.$transaction([
    prisma.staffWorkspaceGrant.findMany({ where: { tenantId, userId }, select: { workspace: true, permissions: true } }),
    prisma.collegeRoleMember.findMany({ where: { tenantId, userId }, select: { role: { select: { workspaces: true } } } }),
  ], { isolationLevel: "RepeatableRead" });
  const workspaceMap = new Map();
  for (const { workspace, permissions } of [...direct, ...inherited.flatMap(({ role }) => role.workspaces)]) {
    const current = workspaceMap.get(workspace) || new Set();
    for (const permission of permissions) current.add(permission);
    workspaceMap.set(workspace, current);
  }
  return workspaceMap;
}
module.exports = { effectiveWorkspaces };
