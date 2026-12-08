-- Historical provider events did not always record a tenant.
ALTER TABLE "billing_events" ALTER COLUMN "tenantId" DROP NOT NULL;
ALTER TABLE "platform_audits"
  ALTER COLUMN "tenantId" DROP NOT NULL,
  ALTER COLUMN "tenantSlug" DROP NOT NULL,
  ALTER COLUMN "tenantName" DROP NOT NULL;
