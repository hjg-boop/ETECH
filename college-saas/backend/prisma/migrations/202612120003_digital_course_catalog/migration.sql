CREATE TABLE "digital_courses" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "title" TEXT NOT NULL,
  "summary" TEXT,
  "subjectId" VARCHAR(24) NOT NULL,
  "branchId" VARCHAR(24) NOT NULL,
  "year" INTEGER NOT NULL,
  "semester" INTEGER NOT NULL,
  "section" TEXT NOT NULL DEFAULT 'A',
  "lessons" JSONB NOT NULL,
  "published" BOOLEAN NOT NULL DEFAULT false,
  "createdById" VARCHAR(24) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "digital_courses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "digital_courses_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "digital_courses_tenantId_id_key" ON "digital_courses"("tenantId", "id");
CREATE INDEX "digital_courses_tenantId_published_branchId_year_semester_section_idx" ON "digital_courses"("tenantId", "published", "branchId", "year", "semester", "section");
CREATE INDEX "digital_courses_tenantId_subjectId_idx" ON "digital_courses"("tenantId", "subjectId");
