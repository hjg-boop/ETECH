-- AlterTable
ALTER TABLE "attendance_sessions" ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'live';

-- CreateTable
CREATE TABLE "attendance_late_events" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "earlierSessionId" VARCHAR(24) NOT NULL,
    "laterSessionId" VARCHAR(24) NOT NULL,
    "date" DATE NOT NULL,
    "policy" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "reviewedById" VARCHAR(24),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_late_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_day_notices" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "date" DATE NOT NULL,
    "recipientHash" TEXT NOT NULL,
    "acceptedStudentIds" JSONB NOT NULL DEFAULT '[]',
    "attemptedStudentIds" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_day_notices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendance_late_events_tenantId_status_date_idx" ON "attendance_late_events"("tenantId", "status", "date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_late_events_tenantId_earlierSessionId_studentId_key" ON "attendance_late_events"("tenantId", "earlierSessionId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_late_events_tenantId_id_key" ON "attendance_late_events"("tenantId", "id");

-- CreateIndex
CREATE INDEX "attendance_day_notices_tenantId_date_idx" ON "attendance_day_notices"("tenantId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_day_notices_tenantId_date_recipientHash_key" ON "attendance_day_notices"("tenantId", "date", "recipientHash");

-- AddForeignKey
ALTER TABLE "attendance_late_events" ADD CONSTRAINT "attendance_late_events_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_late_events" ADD CONSTRAINT "attendance_late_events_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_late_events" ADD CONSTRAINT "attendance_late_events_tenantId_earlierSessionId_fkey" FOREIGN KEY ("tenantId", "earlierSessionId") REFERENCES "attendance_sessions"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_late_events" ADD CONSTRAINT "attendance_late_events_tenantId_laterSessionId_fkey" FOREIGN KEY ("tenantId", "laterSessionId") REFERENCES "attendance_sessions"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_day_notices" ADD CONSTRAINT "attendance_day_notices_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

