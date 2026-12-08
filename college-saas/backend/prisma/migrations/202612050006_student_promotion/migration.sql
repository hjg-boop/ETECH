-- CreateTable
CREATE TABLE "student_promotions" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "fromYear" INTEGER NOT NULL,
    "fromSemester" INTEGER NOT NULL,
    "fromSection" TEXT NOT NULL,
    "toYear" INTEGER NOT NULL,
    "toSemester" INTEGER NOT NULL,
    "toSection" TEXT NOT NULL,
    "academicYear" TEXT NOT NULL,
    "promotedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_promotions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "student_promotions_tenantId_studentId_promotedAt_idx" ON "student_promotions"("tenantId", "studentId", "promotedAt");

-- AddForeignKey
ALTER TABLE "student_promotions" ADD CONSTRAINT "student_promotions_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

