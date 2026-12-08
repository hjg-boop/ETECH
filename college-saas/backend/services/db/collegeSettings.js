
const { getTenantId } = require("../../utils/tenantContext");

async function readCollegeSettings() {

  const tenantId = getTenantId();
  if (!tenantId) throw new Error("College context is missing");
  return require("./prisma").collegeSettings.findUnique({ where: { tenantId: String(tenantId) } });
}

async function writePostgresSettings(tenantId, data) {
  return require("./prisma").collegeSettings.upsert({
    where: { tenantId },
    create: { tenantId, ...data },
    update: data
  });
}

module.exports = { readCollegeSettings, writePostgresSettings };
