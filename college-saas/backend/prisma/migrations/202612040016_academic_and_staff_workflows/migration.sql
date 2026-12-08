-- AlterTable
ALTER TABLE "exams" ADD COLUMN     "registrationDeadline" DATE;

-- CreateTable
CREATE TABLE "exam_registrations" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "examId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_revaluations" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "markId" VARCHAR(24) NOT NULL,
    "markVersion" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "decision" TEXT NOT NULL DEFAULT 'pending',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_revaluations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "placement_training" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER NOT NULL,

    CONSTRAINT "placement_training_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "placement_training_enrollments" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "sessionId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "attended" BOOLEAN,

    CONSTRAINT "placement_training_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "preventive_maintenance" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "assetId" VARCHAR(24) NOT NULL,
    "due" DATE NOT NULL,
    "everyDays" INTEGER,
    "instructions" TEXT NOT NULL,
    "finishedAt" TIMESTAMP(3),
    "completionNote" TEXT,

    CONSTRAINT "preventive_maintenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_shifts" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "day" DATE NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,

    CONSTRAINT "staff_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_salary_structures" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "basic" DECIMAL(12,2) NOT NULL,
    "allowances" DECIMAL(12,2) NOT NULL,
    "deductions" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "staff_salary_structures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "exam_registrations_tenantId_studentId_idx" ON "exam_registrations"("tenantId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_registrations_tenantId_examId_studentId_key" ON "exam_registrations"("tenantId", "examId", "studentId");

-- CreateIndex
CREATE INDEX "exam_revaluations_tenantId_decision_createdAt_idx" ON "exam_revaluations"("tenantId", "decision", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "exam_revaluations_tenantId_markId_markVersion_key" ON "exam_revaluations"("tenantId", "markId", "markVersion");

-- CreateIndex
CREATE INDEX "placement_training_tenantId_startsAt_idx" ON "placement_training"("tenantId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "placement_training_tenantId_id_key" ON "placement_training"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "placement_training_enrollments_tenantId_sessionId_userId_key" ON "placement_training_enrollments"("tenantId", "sessionId", "userId");

-- CreateIndex
CREATE INDEX "preventive_maintenance_tenantId_finishedAt_due_idx" ON "preventive_maintenance"("tenantId", "finishedAt", "due");

-- CreateIndex
CREATE INDEX "staff_shifts_tenantId_day_idx" ON "staff_shifts"("tenantId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "staff_shifts_tenantId_userId_day_key" ON "staff_shifts"("tenantId", "userId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "staff_salary_structures_tenantId_userId_key" ON "staff_salary_structures"("tenantId", "userId");

-- AddForeignKey
ALTER TABLE "exam_registrations" ADD CONSTRAINT "exam_registrations_tenantId_examId_fkey" FOREIGN KEY ("tenantId", "examId") REFERENCES "exams"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_registrations" ADD CONSTRAINT "exam_registrations_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_revaluations" ADD CONSTRAINT "exam_revaluations_tenantId_markId_fkey" FOREIGN KEY ("tenantId", "markId") REFERENCES "marks"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_training" ADD CONSTRAINT "placement_training_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_training_enrollments" ADD CONSTRAINT "placement_training_enrollments_tenantId_sessionId_fkey" FOREIGN KEY ("tenantId", "sessionId") REFERENCES "placement_training"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_training_enrollments" ADD CONSTRAINT "placement_training_enrollments_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "preventive_maintenance" ADD CONSTRAINT "preventive_maintenance_tenantId_assetId_fkey" FOREIGN KEY ("tenantId", "assetId") REFERENCES "campus_assets"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_salary_structures" ADD CONSTRAINT "staff_salary_structures_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_salary_structures" ADD CONSTRAINT "staff_salary_structures_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

