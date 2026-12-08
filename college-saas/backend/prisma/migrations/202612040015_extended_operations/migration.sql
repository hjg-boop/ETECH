-- AlterTable
ALTER TABLE "marks" ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'published';
ALTER TABLE "marks" ALTER COLUMN "status" SET DEFAULT 'draft';
ALTER TABLE "marks" ADD CONSTRAINT "marks_publication_state" CHECK ("status" IN ('draft', 'published'));

-- AlterTable
ALTER TABLE "faculty_payslips" ADD COLUMN     "staffUserId" VARCHAR(24),
ALTER COLUMN "facultyId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "placement_applications" ADD COLUMN     "offerDecision" TEXT,
ADD COLUMN     "offerLetter" BYTEA,
ADD COLUMN "resumeUploadedAt" TIMESTAMP(3),
ADD COLUMN "offerUploadedAt" TIMESTAMP(3),
ADD COLUMN     "resume" BYTEA;

-- CreateTable
CREATE TABLE "exam_seats" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "examId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "room" TEXT NOT NULL,
    "seat" INTEGER NOT NULL,

    CONSTRAINT "exam_seats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_invigilators" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "examId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "room" TEXT NOT NULL,

    CONSTRAINT "exam_invigilators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_attendance" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "day" DATE NOT NULL,
    "checkedInAt" TIMESTAMP(3) NOT NULL,
    "checkedOutAt" TIMESTAMP(3),

    CONSTRAINT "staff_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campus_assets" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "holderId" VARCHAR(24),
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "condition" TEXT NOT NULL DEFAULT 'good',
    "retiredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campus_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_events" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "assetId" VARCHAR(24) NOT NULL,
    "action" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "exam_seats_tenantId_studentId_idx" ON "exam_seats"("tenantId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_seats_tenantId_examId_studentId_key" ON "exam_seats"("tenantId", "examId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_seats_tenantId_examId_room_seat_key" ON "exam_seats"("tenantId", "examId", "room", "seat");

-- CreateIndex
CREATE INDEX "exam_invigilators_tenantId_userId_idx" ON "exam_invigilators"("tenantId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_invigilators_tenantId_examId_userId_key" ON "exam_invigilators"("tenantId", "examId", "userId");

-- CreateIndex
CREATE INDEX "staff_attendance_tenantId_day_idx" ON "staff_attendance"("tenantId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "staff_attendance_tenantId_userId_day_key" ON "staff_attendance"("tenantId", "userId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "campus_assets_tenantId_id_key" ON "campus_assets"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "campus_assets_tenantId_code_key" ON "campus_assets"("tenantId", "code");

-- CreateIndex
CREATE INDEX "asset_events_tenantId_assetId_createdAt_idx" ON "asset_events"("tenantId", "assetId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "faculty_payslips_tenantId_staffUserId_month_key" ON "faculty_payslips"("tenantId", "staffUserId", "month");

-- AddForeignKey
ALTER TABLE "faculty_payslips" ADD CONSTRAINT "faculty_payslips_tenantId_staffUserId_fkey" FOREIGN KEY ("tenantId", "staffUserId") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_seats" ADD CONSTRAINT "exam_seats_tenantId_examId_fkey" FOREIGN KEY ("tenantId", "examId") REFERENCES "exams"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_seats" ADD CONSTRAINT "exam_seats_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_invigilators" ADD CONSTRAINT "exam_invigilators_tenantId_examId_fkey" FOREIGN KEY ("tenantId", "examId") REFERENCES "exams"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_invigilators" ADD CONSTRAINT "exam_invigilators_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_attendance" ADD CONSTRAINT "staff_attendance_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_attendance" ADD CONSTRAINT "staff_attendance_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_assets" ADD CONSTRAINT "campus_assets_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campus_assets" ADD CONSTRAINT "campus_assets_tenantId_holderId_fkey" FOREIGN KEY ("tenantId", "holderId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_events" ADD CONSTRAINT "asset_events_tenantId_assetId_fkey" FOREIGN KEY ("tenantId", "assetId") REFERENCES "campus_assets"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "faculty_payslips" ADD CONSTRAINT "payslips_exactly_one_employee" CHECK (("facultyId" IS NOT NULL) <> ("staffUserId" IS NOT NULL));
