ALTER TABLE "payments" ADD COLUMN "scholarshipApplied" DECIMAL(12,2);
ALTER TABLE "scholarship_awards" ADD COLUMN "requestKey" TEXT;
CREATE UNIQUE INDEX "scholarship_awards_tenantId_accountId_requestKey_key"
  ON "scholarship_awards" ("tenantId","accountId","requestKey");
