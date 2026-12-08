-- Apply after the archive, core, and campus backfills.
BEGIN;

INSERT INTO documents (
  id, "tenantId", title, description, "fileUrl", "publicId", "resourceType", "fileType",
  unit, "fileName", "fileSize", category, "subjectId", "branchId", year, semester,
  "uploadedById", "downloadCount", "createdAt", "updatedAt"
)
SELECT source_id, tenant_id, payload->>'title', payload->>'description',
       payload->>'fileUrl', payload->>'publicId', payload->>'resourceType', payload->>'fileType',
       (payload->>'unit')::integer, payload->>'fileName', (payload->>'fileSize')::integer, payload->>'category',
       payload->>'subject', payload->>'branch', (payload->>'year')::integer, (payload->>'semester')::integer,
       payload->>'uploadedBy', COALESCE((payload->>'downloadCount')::integer, 0),
       COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
       COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Document'
ON CONFLICT (id) DO NOTHING;

INSERT INTO academic_years (id, "tenantId", label, "startDate", "endDate", "isCurrent", "createdAt", "updatedAt")
SELECT source_id, tenant_id, payload->>'label',
       (payload->>'startDate')::timestamptz AT TIME ZONE 'UTC',
       (payload->>'endDate')::timestamptz AT TIME ZONE 'UTC',
       COALESCE((payload->>'isCurrent')::boolean, false),
       COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
       COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'AcademicYear'
ON CONFLICT (id) DO NOTHING;

INSERT INTO audit_logs (id, "tenantId", "userId", "userName", role, action, module, ip, meta, "createdAt")
SELECT source_id, tenant_id, payload->>'user', payload->>'userName', payload->>'role', payload->>'action',
       payload->>'module', payload->>'ip',
       jsonb_strip_nulls(jsonb_build_object('method', payload->>'method', 'path', payload->>'path', 'device', payload->>'device')),
       COALESCE(source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'ActivityLog'
ON CONFLICT (id) DO NOTHING;

COMMIT;
