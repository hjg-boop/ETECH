-- CreateTable
CREATE TABLE "timetable_drafts" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "branchId" VARCHAR(24) NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "section" TEXT NOT NULL,
    "baseToken" TEXT NOT NULL,
    "revision" VARCHAR(24) NOT NULL,
    "slots" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "timetable_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "timetable_publications" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "branchId" VARCHAR(24) NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "section" TEXT NOT NULL,
    "slots" JSONB NOT NULL,
    "publishedBy" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "timetable_publications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_reservations" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "bookId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'waiting',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "library_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "timetable_drafts_class_key" ON "timetable_drafts"("tenantId", "branchId", "year", "semester", "section");

-- CreateIndex
CREATE INDEX "timetable_publications_class_date_idx" ON "timetable_publications"("tenantId", "branchId", "year", "semester", "section", "publishedAt");

-- CreateIndex
CREATE INDEX "library_reservations_queue_idx" ON "library_reservations"("tenantId", "bookId", "status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "library_reservations_student_idx" ON "library_reservations"("tenantId", "studentId", "createdAt");

-- AddForeignKey
ALTER TABLE "timetable_drafts" ADD CONSTRAINT "timetable_drafts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_drafts" ADD CONSTRAINT "timetable_drafts_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "branches"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_publications" ADD CONSTRAINT "timetable_publications_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_publications" ADD CONSTRAINT "timetable_publications_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "branches"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reservations" ADD CONSTRAINT "library_reservations_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reservations" ADD CONSTRAINT "library_reservations_tenantId_bookId_fkey" FOREIGN KEY ("tenantId", "bookId") REFERENCES "library_books"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reservations" ADD CONSTRAINT "library_reservations_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE UNIQUE INDEX "library_reservations_active_student_book_key"
    ON "library_reservations" ("tenantId", "studentId", "bookId") WHERE "status" = 'waiting';
ALTER TABLE "library_reservations"
    ADD CONSTRAINT "library_reservations_status_check" CHECK ("status" IN ('waiting', 'cancelled', 'fulfilled'));
