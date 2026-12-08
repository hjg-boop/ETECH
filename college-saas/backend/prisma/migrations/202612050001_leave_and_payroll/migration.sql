-- AlterTable
ALTER TABLE "campus_cases" ADD COLUMN     "leaveHalfDay" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "leavePolicyId" VARCHAR(24),
ADD COLUMN     "leaveUnits" INTEGER;

-- CreateTable
CREATE TABLE "leave_policies" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "allowanceUnits" INTEGER NOT NULL,
    "carryLimitUnits" INTEGER NOT NULL,
    "paid" BOOLEAN NOT NULL,
    "unlimited" BOOLEAN NOT NULL,
    "excludeWeekends" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leave_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_overtime" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "month" TEXT NOT NULL,
    "approvedMinutes" INTEGER NOT NULL,
    "hourlyAmount" DECIMAL(12,2) NOT NULL,
    "reference" TEXT NOT NULL,

    CONSTRAINT "payroll_overtime_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "leave_policies_tenantId_id_key" ON "leave_policies"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "leave_policies_tenantId_year_code_key" ON "leave_policies"("tenantId", "year", "code");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_overtime_tenantId_userId_month_key" ON "payroll_overtime"("tenantId", "userId", "month");

-- CreateIndex
CREATE INDEX "campus_cases_tenantId_requesterId_leavePolicyId_state_idx" ON "campus_cases"("tenantId", "requesterId", "leavePolicyId", "state");

-- AddForeignKey
ALTER TABLE "campus_cases" ADD CONSTRAINT "campus_cases_tenantId_leavePolicyId_fkey" FOREIGN KEY ("tenantId", "leavePolicyId") REFERENCES "leave_policies"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_policies" ADD CONSTRAINT "leave_policies_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_overtime" ADD CONSTRAINT "payroll_overtime_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_overtime" ADD CONSTRAINT "payroll_overtime_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;


ALTER TABLE "leave_policies" ADD CONSTRAINT "leave_policy_valid_units" CHECK (
  "allowanceUnits" BETWEEN 0 AND 732 AND "carryLimitUnits" BETWEEN 0 AND 732
  AND (NOT "unlimited" OR ("allowanceUnits" = 0 AND "carryLimitUnits" = 0))
);
ALTER TABLE "campus_cases" ADD CONSTRAINT "leave_units_require_policy" CHECK (
  ("leavePolicyId" IS NULL AND "leaveUnits" IS NULL AND NOT "leaveHalfDay") OR
  (kind = 'leave' AND "leavePolicyId" IS NOT NULL AND "leaveUnits" > 0)
);
ALTER TABLE "payroll_overtime" ADD CONSTRAINT "approved_overtime_bounds" CHECK (
  "approvedMinutes" BETWEEN 1 AND 44640 AND "hourlyAmount" > 0
);
