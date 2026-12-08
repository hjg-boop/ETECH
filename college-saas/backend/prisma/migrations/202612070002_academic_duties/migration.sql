-- CreateTable
CREATE TABLE "academic_duties" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "departmentId" VARCHAR(24) NOT NULL,
    "facultyId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24),
    "kind" TEXT NOT NULL,
    "label" TEXT,
    "labKey" TEXT,
    "instruction" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "academic_duties_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "academic_duties_tenantId_departmentId_createdAt_idx" ON "academic_duties"("tenantId", "departmentId", "createdAt");

-- CreateIndex
CREATE INDEX "academic_duties_tenantId_facultyId_endedAt_idx" ON "academic_duties"("tenantId", "facultyId", "endedAt");

-- CreateIndex
CREATE INDEX "academic_duties_tenantId_studentId_endedAt_idx" ON "academic_duties"("tenantId", "studentId", "endedAt");

-- AddForeignKey
ALTER TABLE "academic_duties" ADD CONSTRAINT "academic_duties_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_duties" ADD CONSTRAINT "academic_duties_tenantId_departmentId_fkey" FOREIGN KEY ("tenantId", "departmentId") REFERENCES "departments"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_duties" ADD CONSTRAINT "academic_duties_tenantId_facultyId_fkey" FOREIGN KEY ("tenantId", "facultyId") REFERENCES "faculties"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_duties" ADD CONSTRAINT "academic_duties_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "academic_duties" ADD CONSTRAINT "academic_duties_kind_check" CHECK
    (("kind" = 'mentor' AND "studentId" IS NOT NULL AND "labKey" IS NULL AND "label" IS NULL)
     OR ("kind" = 'lab' AND "studentId" IS NULL AND "labKey" IS NOT NULL AND "label" IS NOT NULL));

CREATE UNIQUE INDEX "academic_duties_active_mentor_key"
    ON "academic_duties" ("tenantId", "studentId") WHERE "kind" = 'mentor' AND "endedAt" IS NULL;
CREATE UNIQUE INDEX "academic_duties_active_lab_key"
    ON "academic_duties" ("tenantId", "departmentId", "labKey") WHERE "kind" = 'lab' AND "endedAt" IS NULL;
