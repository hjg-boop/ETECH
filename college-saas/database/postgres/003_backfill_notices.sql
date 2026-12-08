-- Run after applying the Prisma schema and importing core data and the archive.
-- Existing notices retain their IDs. A missing or cross-tenant reference aborts
-- this entire transaction so the source rows can be repaired and retried.
BEGIN;

INSERT INTO notices (
  id, "tenantId", title, description, "targetScope", "departmentId",
  "branchId", year, semester, priority, "createdById", "publishDate",
  "expiryDate", "createdAt", "updatedAt"
)
SELECT
  source_id, tenant_id, payload->>'title', payload->>'description',
  COALESCE(payload->>'targetScope', 'college'), NULLIF(payload->>'department', ''),
  NULLIF(payload->>'branch', ''), (payload->>'year')::integer,
  (payload->>'semester')::integer, COALESCE(payload->>'priority', 'normal'),
  payload->>'createdBy',
  COALESCE((payload->>'publishDate')::timestamptz, source_created_at, now()) AT TIME ZONE 'UTC',
  (payload->>'expiryDate')::timestamptz AT TIME ZONE 'UTC',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records
WHERE source_model = 'Notice'
ON CONFLICT (id) DO NOTHING;

COMMIT;
