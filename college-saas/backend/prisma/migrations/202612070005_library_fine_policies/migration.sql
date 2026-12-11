CREATE TABLE "library_fine_policies" (
    "tenantId" VARCHAR(24) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "perDayPaise" INTEGER NOT NULL DEFAULT 0,
    "graceDays" INTEGER NOT NULL DEFAULT 0,
    "maxFinePaise" INTEGER,
    "updatedById" VARCHAR(24),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "library_fine_policies_pkey" PRIMARY KEY ("tenantId"),
    CONSTRAINT "library_fine_policies_per_day_check" CHECK ("perDayPaise" >= 0 AND "perDayPaise" <= 10000000),
    CONSTRAINT "library_fine_policies_grace_days_check" CHECK ("graceDays" >= 0 AND "graceDays" <= 365),
    CONSTRAINT "library_fine_policies_max_fine_check" CHECK ("maxFinePaise" IS NULL OR ("maxFinePaise" > 0 AND "maxFinePaise" <= 1000000000)),
    CONSTRAINT "library_fine_policies_enabled_rate_check" CHECK (NOT "enabled" OR "perDayPaise" > 0)
);

ALTER TABLE "library_fine_policies" ADD CONSTRAINT "library_fine_policies_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "library_fine_policies" ADD CONSTRAINT "library_fine_policies_tenantId_updatedById_fkey"
  FOREIGN KEY ("tenantId", "updatedById") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
