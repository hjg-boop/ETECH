-- AlterTable
ALTER TABLE "student_fee_accounts" ADD COLUMN     "importedOpeningBalance" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "erp_import_batches" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "digest" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "actorId" VARCHAR(24) NOT NULL,
    "summary" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "erp_import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "erp_import_batches_tenantId_createdAt_idx" ON "erp_import_batches"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "erp_import_batches_tenantId_digest_key" ON "erp_import_batches"("tenantId", "digest");

-- AddForeignKey
ALTER TABLE "erp_import_batches" ADD CONSTRAINT "erp_import_batches_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

