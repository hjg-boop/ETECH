-- CreateTable
CREATE TABLE "mid_results" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "subjectId" VARCHAR(24) NOT NULL,
    "semester" INTEGER NOT NULL,
    "examType" TEXT NOT NULL,
    "marks" DOUBLE PRECISION,
    "maxMarks" DOUBLE PRECISION NOT NULL,
    "absent" BOOLEAN NOT NULL DEFAULT false,
    "grade" TEXT,
    "gradePoints" DOUBLE PRECISION,
    "enteredById" VARCHAR(24),
    "source" TEXT NOT NULL DEFAULT 'manual',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "publishedAt" TIMESTAMP(3),
    "publishedById" VARCHAR(24),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mid_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT,
    "type" TEXT NOT NULL DEFAULT 'system',
    "link" TEXT,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mid_results_tenantId_studentId_status_idx" ON "mid_results"("tenantId", "studentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "mid_results_tenantId_studentId_subjectId_semester_examType_key" ON "mid_results"("tenantId", "studentId", "subjectId", "semester", "examType");

-- CreateIndex
CREATE INDEX "notifications_tenantId_userId_read_createdAt_idx" ON "notifications"("tenantId", "userId", "read", "createdAt");

-- AddForeignKey
ALTER TABLE "mid_results" ADD CONSTRAINT "mid_results_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mid_results" ADD CONSTRAINT "mid_results_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mid_results" ADD CONSTRAINT "mid_results_tenantId_subjectId_fkey" FOREIGN KEY ("tenantId", "subjectId") REFERENCES "subjects"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mid_results" ADD CONSTRAINT "mid_results_tenantId_enteredById_fkey" FOREIGN KEY ("tenantId", "enteredById") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mid_results" ADD CONSTRAINT "mid_results_tenantId_publishedById_fkey" FOREIGN KEY ("tenantId", "publishedById") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
