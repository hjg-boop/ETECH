-- AlterTable
ALTER TABLE "campus_cases" ADD COLUMN     "leaveEndorsedAt" TIMESTAMP(3),
ADD COLUMN     "leaveRoute" TEXT NOT NULL DEFAULT 'leadership';

-- AlterTable
ALTER TABLE "leave_policies" ADD COLUMN     "approvalRoute" TEXT NOT NULL DEFAULT 'leadership';

-- CreateTable
CREATE TABLE "payroll_filings" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "scheme" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'prepared',
    "dueOn" DATE NOT NULL,
    "preparedById" VARCHAR(24) NOT NULL,
    "preparedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "snapshot" JSONB NOT NULL,
    "acceptanceReference" TEXT,
    "acceptedOn" DATE,
    "recordedById" VARCHAR(24),

    CONSTRAINT "payroll_filings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payroll_filings_tenantId_period_idx" ON "payroll_filings"("tenantId", "period");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_filings_tenantId_scheme_period_key" ON "payroll_filings"("tenantId", "scheme", "period");

-- AddForeignKey
ALTER TABLE "payroll_filings" ADD CONSTRAINT "payroll_filings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

