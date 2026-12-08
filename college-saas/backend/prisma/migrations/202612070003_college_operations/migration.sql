-- AlterTable
ALTER TABLE "timetable_drafts" ADD COLUMN     "scheduleError" TEXT,
ADD COLUMN     "scheduledAt" TIMESTAMP(3),
ADD COLUMN     "scheduledById" VARCHAR(24);

-- AlterTable
ALTER TABLE "library_books" ADD COLUMN     "trackCopies" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "library_issues" ADD COLUMN     "copyId" VARCHAR(24),
ADD COLUMN     "finePaise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "fineReason" TEXT,
ADD COLUMN     "fineReference" TEXT,
ADD COLUMN     "fineSettledAt" TIMESTAMP(3),
ADD COLUMN     "fineState" TEXT;

-- CreateTable
CREATE TABLE "library_copies" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "bookId" VARCHAR(24) NOT NULL,
    "barcode" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'available',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_copies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "library_copies_tenantId_bookId_state_idx" ON "library_copies"("tenantId", "bookId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "library_copies_tenantId_id_key" ON "library_copies"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "library_copies_tenantId_barcode_key" ON "library_copies"("tenantId", "barcode");

-- CreateIndex
CREATE INDEX "timetable_drafts_scheduledAt_idx" ON "timetable_drafts"("scheduledAt");

-- AddForeignKey
ALTER TABLE "library_copies" ADD CONSTRAINT "library_copies_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_copies" ADD CONSTRAINT "library_copies_tenantId_bookId_fkey" FOREIGN KEY ("tenantId", "bookId") REFERENCES "library_books"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_issues" ADD CONSTRAINT "library_issues_tenantId_copyId_fkey" FOREIGN KEY ("tenantId", "copyId") REFERENCES "library_copies"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "library_copies" ADD CONSTRAINT "library_copies_state_check"
    CHECK ("state" IN ('available', 'issued', 'damaged', 'lost'));
ALTER TABLE "library_issues" ADD CONSTRAINT "library_issues_fine_check"
    CHECK (("finePaise" = 0 AND "fineState" IS NULL) OR
           ("finePaise" > 0 AND "fineState" IS NOT NULL AND "fineState" IN ('pending', 'paid', 'waived')));
CREATE UNIQUE INDEX "library_issues_active_copy_key"
    ON "library_issues" ("tenantId", "copyId") WHERE "copyId" IS NOT NULL AND "status" = 'issued';
