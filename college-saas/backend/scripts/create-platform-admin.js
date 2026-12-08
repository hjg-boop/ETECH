const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "../../.env") });
require("dotenv").config();
const bcrypt = require("bcryptjs");
const prisma = require("../services/db/prisma");
const { newId } = require("../services/db/id");

async function main() {
  const { PLATFORM_ADMIN_NAME: name = "Platform Admin", PLATFORM_ADMIN_EMAIL, PLATFORM_ADMIN_PASSWORD: password } = process.env;
  const email = PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email || "") || !password || password.length < 10 || Buffer.byteLength(password) > 72) {
    throw new Error("Set PLATFORM_ADMIN_EMAIL and a PLATFORM_ADMIN_PASSWORD of 10 to 72 bytes.");
  }
  const result = await prisma.platformAdmin.createMany({
    data: { id: newId(), name: name.trim(), email, password: await bcrypt.hash(password, 12) },
    skipDuplicates: true,
  });
  console.log(result.count ? "Platform administrator created." : "A platform administrator with that email already exists.");
}

main().catch((error) => {
  console.error(error.code ? `Platform administrator creation failed: ${error.code}` : error.message);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
