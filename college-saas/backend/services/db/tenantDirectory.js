// Keep the public identifier shape used by the API.

async function findPostgresTenant(where) {
  const prisma = require("./prisma");
  const tenant = await prisma.tenant.findUnique({ where });
  return tenant && { ...tenant, _id: tenant.id };
}

module.exports = { findPostgresTenant };
