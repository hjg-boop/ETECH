-- AlterTable
ALTER TABLE "attendance_sessions" ADD COLUMN     "importBatchId" VARCHAR(24),
ADD COLUMN     "importedAt" TIMESTAMP(3),
ADD COLUMN     "importedById" VARCHAR(24);

-- CreateTable
CREATE TABLE "attendance_import_batches" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "kind" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "replaceLive" BOOLEAN NOT NULL DEFAULT false,
    "importedById" VARCHAR(24) NOT NULL,
    "rowCount" INTEGER NOT NULL,
    "input" JSONB NOT NULL,
    "previewFingerprint" TEXT NOT NULL,
    "undoSnapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "importedAt" TIMESTAMP(3),
    "undoneAt" TIMESTAMP(3),

    CONSTRAINT "attendance_import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_opening_balances" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "subjectId" VARCHAR(24) NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "classesHeld" INTEGER NOT NULL,
    "classesAttended" INTEGER NOT NULL,
    "rangeStart" DATE,
    "rangeEnd" DATE NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'import',
    "importBatchId" VARCHAR(24) NOT NULL,
    "importedById" VARCHAR(24) NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_opening_balances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendance_import_batches_tenantId_digest_status_idx" ON "attendance_import_batches"("tenantId", "digest", "status");

-- CreateIndex
CREATE INDEX "attendance_import_batches_tenantId_createdAt_idx" ON "attendance_import_batches"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_import_batches_tenantId_id_key" ON "attendance_import_batches"("tenantId", "id");

-- CreateIndex
CREATE INDEX "attendance_opening_balances_tenantId_subjectId_rangeEnd_idx" ON "attendance_opening_balances"("tenantId", "subjectId", "rangeEnd");

-- CreateIndex
CREATE INDEX "attendance_opening_balances_tenantId_importBatchId_idx" ON "attendance_opening_balances"("tenantId", "importBatchId");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_opening_balances_tenantId_studentId_subjectId_ye_key" ON "attendance_opening_balances"("tenantId", "studentId", "subjectId", "year", "semester");

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_tenantId_importBatchId_fkey" FOREIGN KEY ("tenantId", "importBatchId") REFERENCES "attendance_import_batches"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_import_batches" ADD CONSTRAINT "attendance_import_batches_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_opening_balances" ADD CONSTRAINT "attendance_opening_balances_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_opening_balances" ADD CONSTRAINT "attendance_opening_balances_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_opening_balances" ADD CONSTRAINT "attendance_opening_balances_tenantId_subjectId_fkey" FOREIGN KEY ("tenantId", "subjectId") REFERENCES "subjects"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_opening_balances" ADD CONSTRAINT "attendance_opening_balances_tenantId_importBatchId_fkey" FOREIGN KEY ("tenantId", "importBatchId") REFERENCES "attendance_import_batches"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "attendance_opening_balances" ADD CONSTRAINT "attendance_opening_balance_counts_check"
CHECK ("classesHeld" > 0 AND "classesAttended" >= 0 AND "classesAttended" <= "classesHeld" AND ("rangeStart" IS NULL OR "rangeStart" <= "rangeEnd"));
