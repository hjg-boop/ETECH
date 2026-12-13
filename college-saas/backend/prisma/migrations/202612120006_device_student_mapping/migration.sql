ALTER TABLE "campus_device_events" ADD COLUMN "studentId" VARCHAR(24);
CREATE INDEX "campus_device_events_tenantId_studentId_occurredAt_idx" ON "campus_device_events"("tenantId", "studentId", "occurredAt");
