ALTER TABLE "canteen_topups" ADD COLUMN "providerMode" TEXT;
CREATE TABLE "canteen_notifications" (
 "id" VARCHAR(24) PRIMARY KEY, "tenantId" VARCHAR(24) NOT NULL, "studentId" VARCHAR(24) NOT NULL,
 "event" TEXT NOT NULL, "dedupeKey" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'queued',
 "attempts" INTEGER NOT NULL DEFAULT 0, "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "leaseUntil" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("tenantId","dedupeKey"),
 FOREIGN KEY ("tenantId","studentId") REFERENCES "students"("tenantId","id") ON DELETE RESTRICT
);
CREATE INDEX ON "canteen_notifications" ("tenantId","status","nextAttemptAt");
