ALTER TYPE "StaffWorkspace" ADD VALUE 'principal';
ALTER TYPE "StaffWorkspace" ADD VALUE 'vice_principal';

ALTER TABLE "staff_workspace_grants"
    ADD COLUMN "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE TYPE "PayrollReviewStatus" AS ENUM ('pending', 'approved', 'changes_requested');

ALTER TABLE "faculty_payslips"
    ADD COLUMN "preparedById" VARCHAR(24),
    ADD COLUMN "reviewStatus" "PayrollReviewStatus",
    ADD COLUMN "reviewRequestId" VARCHAR(24),
    ADD COLUMN "reviewNote" VARCHAR(500);

CREATE INDEX "attendance_sessions_tenantId_date_idx" ON "attendance_sessions"("tenantId", "date");
CREATE INDEX "exams_tenantId_date_idx" ON "exams"("tenantId", "date");
