-- AlterTable
ALTER TABLE "college_settings" ADD COLUMN     "staffSelfExitEnabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "staff_personal_profiles" (
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "designation" TEXT,
    "bankAccountEnc" TEXT,
    "bankLast4" TEXT,
    "identityNumberEnc" TEXT,
    "identityLast4" TEXT,
    "approvedSalaryRequest" DECIMAL(12,2),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_personal_profiles_pkey" PRIMARY KEY ("tenantId","userId")
);

-- CreateTable
CREATE TABLE "staff_profile_changes" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "field" TEXT NOT NULL,
    "requestedEnc" TEXT,
    "displayValue" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewedById" VARCHAR(24),
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_profile_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "staff_profile_changes_tenantId_status_createdAt_idx" ON "staff_profile_changes"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "staff_profile_changes_tenantId_userId_createdAt_idx" ON "staff_profile_changes"("tenantId", "userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "staff_profile_changes_tenantId_id_key" ON "staff_profile_changes"("tenantId", "id");

-- AddForeignKey
ALTER TABLE "staff_personal_profiles" ADD CONSTRAINT "staff_personal_profiles_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_personal_profiles" ADD CONSTRAINT "staff_personal_profiles_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_profile_changes" ADD CONSTRAINT "staff_profile_changes_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_profile_changes" ADD CONSTRAINT "staff_profile_changes_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

