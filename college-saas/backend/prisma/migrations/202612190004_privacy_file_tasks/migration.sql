CREATE TABLE "privacy_file_deletions" (
  "id" VARCHAR(24) PRIMARY KEY, "tenantId" VARCHAR(24) NOT NULL, "studentId" VARCHAR(24) NOT NULL,
  "referenceHash" TEXT NOT NULL, "reference" JSONB NOT NULL, "status" TEXT NOT NULL DEFAULT 'pending',
  "attempts" INTEGER NOT NULL DEFAULT 0, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("tenantId","studentId") REFERENCES "students" ("tenantId","id") ON DELETE RESTRICT,
  UNIQUE ("tenantId","referenceHash")
);
CREATE INDEX "privacy_file_deletions_tenantId_studentId_idx" ON "privacy_file_deletions" ("tenantId","studentId");
