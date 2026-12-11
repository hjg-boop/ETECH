ALTER TABLE "fee_heads"
  ADD COLUMN "branchId" VARCHAR(24),
  ADD COLUMN "cohortAdmissionYear" INTEGER,
  ADD COLUMN "cohortDurationYears" INTEGER;

DROP INDEX "fee_heads_tenantId_name_academicYear_key";
CREATE UNIQUE INDEX "fee_heads_tenantId_name_academicYear_branchId_key"
  ON "fee_heads"("tenantId", "name", "academicYear", "branchId");
CREATE INDEX "fee_heads_tenantId_cohortAdmissionYear_branchId_category_idx"
  ON "fee_heads"("tenantId", "cohortAdmissionYear", "branchId", "category");

ALTER TABLE "fee_heads"
  ADD CONSTRAINT "fee_heads_tenantId_branchId_fkey"
  FOREIGN KEY ("tenantId", "branchId") REFERENCES "branches"("tenantId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "fee_heads"
  ADD CONSTRAINT "fee_heads_cohort_duration_check"
  CHECK (("cohortAdmissionYear" IS NULL AND "cohortDurationYears" IS NULL)
    OR ("cohortAdmissionYear" IS NOT NULL AND "cohortDurationYears" BETWEEN 1 AND 10));
