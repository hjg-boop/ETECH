const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
require("dotenv").config();
const bcrypt = require("bcryptjs");
const prisma = require("./services/db/prisma");
const { newId } = require("./services/db/id");
const { validateSlug } = require("./utils/slug");
const { buildSampleSite } = require("./utils/sampleSite");

async function seed() {
  const slug = validateSlug(process.env.SEED_TENANT_SLUG || "campus-demo");
  const name = process.env.SEED_TENANT_NAME || "Demo College";
  const email = (process.env.ADMIN_EMAIL || "admin@example.test").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!slug.ok) throw new Error(slug.message);
  if (!password || password.length < 10 || Buffer.byteLength(password) > 72) {
    throw new Error("Set ADMIN_PASSWORD to at least 10 characters and at most 72 bytes.");
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.upsert({
      where: { slug: slug.slug },
      create: { id: newId(), slug: slug.slug, name, ownerEmail: email, plan: "growth", status: "active" },
      update: {},
    });
    const tenantId = tenant.id;
    await tx.user.createMany({
      data: { id: newId(), tenantId, email, name: process.env.ADMIN_NAME || "College Administrator", role: "admin", password: passwordHash },
      skipDuplicates: true,
    });
    await tx.collegeSettings.upsert({
      where: { tenantId },
      create: { tenantId, collegeName: tenant.name, email, site: { ...buildSampleSite(tenant.name), isSample: true } },
      update: {},
    });
    const department = await tx.department.upsert({
      where: { tenantId_code: { tenantId, code: "CSE" } },
      create: { id: newId(), tenantId, code: "CSE", name: "Computer Science and Engineering" },
      update: {},
    });
    await tx.branch.upsert({
      where: { tenantId_code_departmentId: { tenantId, code: "CSE", departmentId: department.id } },
      create: { id: newId(), tenantId, departmentId: department.id, code: "CSE", name: department.name },
      update: {},
    });
  });
  console.log(`Demo college "${slug.slug}" is ready.`);
}

seed().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
