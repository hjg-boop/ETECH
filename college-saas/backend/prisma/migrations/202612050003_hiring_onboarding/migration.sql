-- CreateTable
CREATE TABLE "hiring_candidates" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "requisitionId" VARCHAR(24) NOT NULL,
    "employeeId" VARCHAR(24),
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "applicationNotes" TEXT NOT NULL,
    "interviewAt" TIMESTAMP(3),
    "interviewLocation" TEXT,
    "interviewNotes" TEXT,
    "offerSalary" DECIMAL(12,2),
    "joiningDay" DATE,
    "offerTerms" TEXT,
    "offerResponseNote" TEXT,
    "state" TEXT NOT NULL DEFAULT 'applied',
    "onboarding" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hiring_candidates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hiring_candidates_tenantId_requisitionId_state_createdAt_idx" ON "hiring_candidates"("tenantId", "requisitionId", "state", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "hiring_candidates_tenantId_requisitionId_email_key" ON "hiring_candidates"("tenantId", "requisitionId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "hiring_candidates_tenantId_employeeId_key" ON "hiring_candidates"("tenantId", "employeeId");

-- AddForeignKey
ALTER TABLE "hiring_candidates" ADD CONSTRAINT "hiring_candidates_tenantId_requisitionId_fkey" FOREIGN KEY ("tenantId", "requisitionId") REFERENCES "governance_records"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hiring_candidates" ADD CONSTRAINT "hiring_candidates_tenantId_employeeId_fkey" FOREIGN KEY ("tenantId", "employeeId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

