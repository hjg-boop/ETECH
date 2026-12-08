-- AlterTable
ALTER TABLE "faculty_payslips" ADD COLUMN     "calculation" JSONB;

-- AlterTable
ALTER TABLE "placement_applications" ADD COLUMN     "annualPackage" DECIMAL(12,2),
ADD COLUMN     "offerRespondedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "meeting_attendees" (
    "tenantId" VARCHAR(24) NOT NULL,
    "meetingId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "response" TEXT NOT NULL DEFAULT 'invited',
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "meeting_attendees_pkey" PRIMARY KEY ("tenantId","meetingId","userId")
);

-- CreateIndex
CREATE INDEX "meeting_attendees_tenantId_userId_idx" ON "meeting_attendees"("tenantId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "governance_records_tenantId_id_key" ON "governance_records"("tenantId", "id");

-- AddForeignKey
ALTER TABLE "meeting_attendees" ADD CONSTRAINT "meeting_attendees_tenantId_meetingId_fkey" FOREIGN KEY ("tenantId", "meetingId") REFERENCES "governance_records"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_attendees" ADD CONSTRAINT "meeting_attendees_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;


INSERT INTO "meeting_attendees" ("tenantId","meetingId","userId")
SELECT "tenantId",id,"ownerId" FROM "governance_records" WHERE kind='meeting' AND "ownerId" IS NOT NULL
ON CONFLICT DO NOTHING;

ALTER TABLE "placement_applications" ADD CONSTRAINT "placement_annual_package_positive" CHECK ("annualPackage" IS NULL OR "annualPackage" > 0);
