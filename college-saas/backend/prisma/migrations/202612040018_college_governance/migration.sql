-- CreateTable
CREATE TABLE "governance_records" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "departmentId" VARCHAR(24),
    "ownerId" VARCHAR(24),
    "createdById" VARCHAR(24) NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "decisionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "governance_records_tenantId_kind_state_createdAt_idx" ON "governance_records"("tenantId", "kind", "state", "createdAt");

-- CreateIndex
CREATE INDEX "governance_records_tenantId_ownerId_createdAt_idx" ON "governance_records"("tenantId", "ownerId", "createdAt");

-- AddForeignKey
ALTER TABLE "governance_records" ADD CONSTRAINT "governance_records_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_records" ADD CONSTRAINT "governance_records_tenantId_departmentId_fkey" FOREIGN KEY ("tenantId", "departmentId") REFERENCES "departments"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_records" ADD CONSTRAINT "governance_records_tenantId_ownerId_fkey" FOREIGN KEY ("tenantId", "ownerId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

