-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "groupReportingEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "groupReportingPartnerId" VARCHAR(24);

-- AlterTable
ALTER TABLE "campus_event_registrations" ADD COLUMN     "checkInHash" TEXT,
ADD COLUMN     "checkedInAt" TIMESTAMP(3),
ADD COLUMN     "checkedInById" VARCHAR(24);

-- CreateTable
CREATE TABLE "campus_development" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "organization" TEXT,
    "startsOn" DATE,
    "endsOn" DATE,
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "reviewNote" TEXT,
    "reviewedById" VARCHAR(24),
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campus_development_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campus_evidence" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "framework" TEXT NOT NULL,
    "criterion" TEXT NOT NULL,
    "academicYear" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "file" JSONB,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "createdById" VARCHAR(24) NOT NULL,
    "reviewedById" VARCHAR(24),
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campus_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campus_clubs" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campus_clubs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campus_club_members" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "clubId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campus_club_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campus_vendors" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "contactEmail" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campus_vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campus_substitutions" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "slotId" VARCHAR(24) NOT NULL,
    "facultyId" VARCHAR(24) NOT NULL,
    "date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'assigned',
    "createdById" VARCHAR(24) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campus_substitutions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campus_service_charges" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "requestKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'due',
    "createdById" VARCHAR(24) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campus_service_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campus_clinic_visits" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'requested',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campus_clinic_visits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campus_report_schedules" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "nextRunAt" TIMESTAMP(3) NOT NULL,
    "lastAttemptAt" TIMESTAMP(3),
    "lastStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campus_report_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "campus_development_tenantId_kind_status_createdAt_idx" ON "campus_development"("tenantId", "kind", "status", "createdAt");

-- CreateIndex
CREATE INDEX "campus_development_tenantId_studentId_createdAt_idx" ON "campus_development"("tenantId", "studentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "campus_development_tenantId_id_key" ON "campus_development"("tenantId", "id");

-- CreateIndex
CREATE INDEX "campus_evidence_tenantId_framework_academicYear_status_idx" ON "campus_evidence"("tenantId", "framework", "academicYear", "status");

-- CreateIndex
CREATE UNIQUE INDEX "campus_evidence_tenantId_id_key" ON "campus_evidence"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "campus_clubs_tenantId_id_key" ON "campus_clubs"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "campus_clubs_tenantId_name_key" ON "campus_clubs"("tenantId", "name");

-- CreateIndex
CREATE INDEX "campus_club_members_tenantId_studentId_idx" ON "campus_club_members"("tenantId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "campus_club_members_tenantId_clubId_studentId_key" ON "campus_club_members"("tenantId", "clubId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "campus_vendors_tenantId_id_key" ON "campus_vendors"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "campus_vendors_tenantId_name_key" ON "campus_vendors"("tenantId", "name");

-- CreateIndex
CREATE INDEX "campus_substitutions_tenantId_facultyId_date_idx" ON "campus_substitutions"("tenantId", "facultyId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "campus_substitutions_tenantId_id_key" ON "campus_substitutions"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "campus_substitutions_tenantId_slotId_date_key" ON "campus_substitutions"("tenantId", "slotId", "date");

-- CreateIndex
CREATE INDEX "campus_service_charges_tenantId_studentId_status_idx" ON "campus_service_charges"("tenantId", "studentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "campus_service_charges_tenantId_id_key" ON "campus_service_charges"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "campus_service_charges_tenantId_requestKey_key" ON "campus_service_charges"("tenantId", "requestKey");

-- CreateIndex
CREATE INDEX "campus_clinic_visits_tenantId_studentId_scheduledAt_idx" ON "campus_clinic_visits"("tenantId", "studentId", "scheduledAt");

-- CreateIndex
CREATE INDEX "campus_clinic_visits_tenantId_status_scheduledAt_idx" ON "campus_clinic_visits"("tenantId", "status", "scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "campus_clinic_visits_tenantId_id_key" ON "campus_clinic_visits"("tenantId", "id");

-- CreateIndex
CREATE INDEX "campus_report_schedules_enabled_nextRunAt_idx" ON "campus_report_schedules"("enabled", "nextRunAt");

-- CreateIndex
CREATE UNIQUE INDEX "campus_report_schedules_tenantId_userId_key" ON "campus_report_schedules"("tenantId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "campus_event_registrations_checkInHash_key" ON "campus_event_registrations"("checkInHash");

-- AddForeignKey
ALTER TABLE "campus_development" ADD CONSTRAINT "campus_development_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_development" ADD CONSTRAINT "campus_development_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_evidence" ADD CONSTRAINT "campus_evidence_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_clubs" ADD CONSTRAINT "campus_clubs_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_club_members" ADD CONSTRAINT "campus_club_members_tenantId_clubId_fkey" FOREIGN KEY ("tenantId", "clubId") REFERENCES "campus_clubs"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_club_members" ADD CONSTRAINT "campus_club_members_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_vendors" ADD CONSTRAINT "campus_vendors_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_substitutions" ADD CONSTRAINT "campus_substitutions_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_substitutions" ADD CONSTRAINT "campus_substitutions_tenantId_slotId_fkey" FOREIGN KEY ("tenantId", "slotId") REFERENCES "timetable_slots"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_substitutions" ADD CONSTRAINT "campus_substitutions_tenantId_facultyId_fkey" FOREIGN KEY ("tenantId", "facultyId") REFERENCES "faculties"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_service_charges" ADD CONSTRAINT "campus_service_charges_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_service_charges" ADD CONSTRAINT "campus_service_charges_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_clinic_visits" ADD CONSTRAINT "campus_clinic_visits_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_clinic_visits" ADD CONSTRAINT "campus_clinic_visits_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_report_schedules" ADD CONSTRAINT "campus_report_schedules_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "campus_service_charges" ADD CONSTRAINT "campus_charge_positive" CHECK ("amountPaise" > 0);
ALTER TABLE "campus_service_charges" ADD CONSTRAINT "campus_charge_valid_state" CHECK ("status" IN ('due','paid','cancelled'));
ALTER TABLE "campus_development" ADD CONSTRAINT "campus_development_valid_kind" CHECK ("kind" IN ('portfolio','internship','scholarship','alumni','clearance'));
