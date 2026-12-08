-- CreateTable
CREATE TABLE "online_exams" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "title" TEXT NOT NULL,
    "subjectId" VARCHAR(24) NOT NULL,
    "branchId" VARCHAR(24) NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "questions" JSONB NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 30,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "createdById" VARCHAR(24),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "online_exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "online_exam_submissions" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "examId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "answers" JSONB NOT NULL,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "maxScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "online_exam_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "online_exams_tenantId_branchId_year_semester_endTime_idx" ON "online_exams"("tenantId", "branchId", "year", "semester", "endTime");

-- CreateIndex
CREATE UNIQUE INDEX "online_exams_tenantId_id_key" ON "online_exams"("tenantId", "id");

-- CreateIndex
CREATE INDEX "online_exam_submissions_tenantId_studentId_idx" ON "online_exam_submissions"("tenantId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "online_exam_submissions_tenantId_examId_studentId_key" ON "online_exam_submissions"("tenantId", "examId", "studentId");

-- AddForeignKey
ALTER TABLE "online_exams" ADD CONSTRAINT "online_exams_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exams" ADD CONSTRAINT "online_exams_tenantId_subjectId_fkey" FOREIGN KEY ("tenantId", "subjectId") REFERENCES "subjects"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exams" ADD CONSTRAINT "online_exams_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "branches"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exams" ADD CONSTRAINT "online_exams_tenantId_createdById_fkey" FOREIGN KEY ("tenantId", "createdById") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam_submissions" ADD CONSTRAINT "online_exam_submissions_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam_submissions" ADD CONSTRAINT "online_exam_submissions_tenantId_examId_fkey" FOREIGN KEY ("tenantId", "examId") REFERENCES "online_exams"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam_submissions" ADD CONSTRAINT "online_exam_submissions_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
