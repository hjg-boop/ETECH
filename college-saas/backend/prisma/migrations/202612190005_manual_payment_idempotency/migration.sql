ALTER TABLE "payments" ADD COLUMN "requestKey" TEXT;
CREATE UNIQUE INDEX "payments_tenantId_requestKey_key" ON "payments" ("tenantId", "requestKey");
