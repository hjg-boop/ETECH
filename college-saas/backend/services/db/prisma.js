const { PrismaClient } = require('@prisma/client');

const globalForPrisma = globalThis;
const prisma = globalForPrisma.__campusPrisma || new PrismaClient({
  omit: { placementApplication: { resume: true, offerLetter: true } },
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

if (process.env.NODE_ENV !== 'production') globalForPrisma.__campusPrisma = prisma;

module.exports = prisma;
