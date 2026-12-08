-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'staff';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StaffWorkspace" ADD VALUE 'examination_cell';
ALTER TYPE "StaffWorkspace" ADD VALUE 'placement_officer';
ALTER TYPE "StaffWorkspace" ADD VALUE 'receptionist';
ALTER TYPE "StaffWorkspace" ADD VALUE 'maintenance_support';

-- CreateTable
CREATE TABLE "campus_cases" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "requesterId" VARCHAR(24) NOT NULL,
    "assigneeId" VARCHAR(24),
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'open',
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "startDate" DATE,
    "endDate" DATE,
    "response" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campus_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campus_visits" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "purpose" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "appointmentAt" TIMESTAMP(3),
    "checkedInAt" TIMESTAMP(3),
    "checkedOutAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campus_visits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "placement_companies" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "contactEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "placement_companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "placement_drives" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "companyId" VARCHAR(24) NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "minYear" INTEGER NOT NULL,
    "deadline" DATE NOT NULL,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "placement_drives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "placement_applications" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "driveId" VARCHAR(24) NOT NULL,
    "applicantId" VARCHAR(24) NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'applied',
    "interviewAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "placement_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "result_reviews" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "branchId" VARCHAR(24) NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "section" TEXT NOT NULL,
    "examType" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'pending',
    "submittedById" VARCHAR(24) NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "result_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "campus_cases_tenantId_kind_state_createdAt_idx" ON "campus_cases"("tenantId", "kind", "state", "createdAt");

-- CreateIndex
CREATE INDEX "campus_cases_tenantId_requesterId_createdAt_idx" ON "campus_cases"("tenantId", "requesterId", "createdAt");

-- CreateIndex
CREATE INDEX "campus_visits_tenantId_createdAt_idx" ON "campus_visits"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "placement_companies_tenantId_id_key" ON "placement_companies"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "placement_companies_tenantId_name_key" ON "placement_companies"("tenantId", "name");

-- CreateIndex
CREATE INDEX "placement_drives_tenantId_deadline_idx" ON "placement_drives"("tenantId", "deadline");

-- CreateIndex
CREATE UNIQUE INDEX "placement_drives_tenantId_id_key" ON "placement_drives"("tenantId", "id");

-- CreateIndex
CREATE INDEX "placement_applications_tenantId_applicantId_idx" ON "placement_applications"("tenantId", "applicantId");

-- CreateIndex
CREATE UNIQUE INDEX "placement_applications_tenantId_driveId_applicantId_key" ON "placement_applications"("tenantId", "driveId", "applicantId");

-- CreateIndex
CREATE INDEX "result_reviews_tenantId_state_updatedAt_idx" ON "result_reviews"("tenantId", "state", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "result_reviews_tenantId_branchId_year_semester_section_exam_key" ON "result_reviews"("tenantId", "branchId", "year", "semester", "section", "examType");

-- AddForeignKey
ALTER TABLE "campus_cases" ADD CONSTRAINT "campus_cases_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_cases" ADD CONSTRAINT "campus_cases_tenantId_requesterId_fkey" FOREIGN KEY ("tenantId", "requesterId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_cases" ADD CONSTRAINT "campus_cases_tenantId_assigneeId_fkey" FOREIGN KEY ("tenantId", "assigneeId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_visits" ADD CONSTRAINT "campus_visits_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_companies" ADD CONSTRAINT "placement_companies_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_drives" ADD CONSTRAINT "placement_drives_tenantId_companyId_fkey" FOREIGN KEY ("tenantId", "companyId") REFERENCES "placement_companies"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_applications" ADD CONSTRAINT "placement_applications_tenantId_driveId_fkey" FOREIGN KEY ("tenantId", "driveId") REFERENCES "placement_drives"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_applications" ADD CONSTRAINT "placement_applications_tenantId_applicantId_fkey" FOREIGN KEY ("tenantId", "applicantId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_reviews" ADD CONSTRAINT "result_reviews_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_reviews" ADD CONSTRAINT "result_reviews_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "branches"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

