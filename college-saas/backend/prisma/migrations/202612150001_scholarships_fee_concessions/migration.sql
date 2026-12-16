CREATE TABLE "scholarship_awards" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "accountId" VARCHAR(24) NOT NULL,
  "schemeName" TEXT NOT NULL,
  "reference" TEXT,
  "awardedAmount" DECIMAL(12,2) NOT NULL,
  "receivedAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "notes" TEXT,
  "createdById" VARCHAR(24) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "scholarship_awards_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "scholarship_awards_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "scholarship_awards_tenantId_accountId_fkey" FOREIGN KEY ("tenantId", "accountId") REFERENCES "student_fee_accounts"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "scholarship_awards_amounts_check" CHECK ("awardedAmount" >= 0 AND "receivedAmount" >= 0 AND "receivedAmount" <= "awardedAmount")
);
CREATE UNIQUE INDEX "scholarship_awards_tenantId_id_key" ON "scholarship_awards"("tenantId", "id");
CREATE INDEX "scholarship_awards_tenantId_accountId_status_idx" ON "scholarship_awards"("tenantId", "accountId", "status");

CREATE TABLE "fee_concession_requests" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "accountId" VARCHAR(24) NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "requestedById" VARCHAR(24) NOT NULL,
  "reviewedById" VARCHAR(24),
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "fee_concession_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fee_concession_requests_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_concession_requests_tenantId_accountId_fkey" FOREIGN KEY ("tenantId", "accountId") REFERENCES "student_fee_accounts"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_concession_requests_amount_check" CHECK ("amount" > 0)
);
CREATE UNIQUE INDEX "fee_concession_requests_tenantId_id_key" ON "fee_concession_requests"("tenantId", "id");
CREATE INDEX "fee_concession_requests_tenantId_status_createdAt_idx" ON "fee_concession_requests"("tenantId", "status", "createdAt");
CREATE INDEX "fee_concession_requests_tenantId_accountId_createdAt_idx" ON "fee_concession_requests"("tenantId", "accountId", "createdAt");
