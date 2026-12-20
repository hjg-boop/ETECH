ALTER TABLE "tenants" ADD COLUMN "adminMfaEnforceAt" TIMESTAMP(3);
CREATE TABLE "login_attempts" (
  "scope" TEXT NOT NULL, "key" TEXT NOT NULL, "attempts" INTEGER NOT NULL,
  "level" INTEGER NOT NULL, "lockedUntil" TIMESTAMP(3), "expiresAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("scope", "key")
);
CREATE INDEX "login_attempts_expiresAt_idx" ON "login_attempts" ("expiresAt");
