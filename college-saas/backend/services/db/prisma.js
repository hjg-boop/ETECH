const { PrismaClient } = require('@prisma/client');

const globalForPrisma = globalThis;
const prisma = globalForPrisma.__campusPrisma || new PrismaClient({
  omit: { canteenTopup: { checkoutSession: true }, placementApplication: { resume: true, offerLetter: true } },
  log: [],
});

if (process.env.NODE_ENV !== 'production') globalForPrisma.__campusPrisma = prisma;

module.exports = prisma;
