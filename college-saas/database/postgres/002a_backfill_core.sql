-- Load the prepared archive before running this transactional PostgreSQL import.
BEGIN;

INSERT INTO tenants (
  "id", "name", "slug", "customDomain", "ownerEmail", "razorpaySubscriptionId", "internalNotes", "termsVersion",
  "plan", "status", "trialEndsAt", "currentPeriodEnd", "pastDueSince", "termsAcceptedAt", "limitOverrides",
  "featureOverrides", "createdAt", "updatedAt"
)
SELECT
  source_id,
  payload->>'name',
  payload->>'slug',
  payload->>'customDomain',
  payload->>'ownerEmail',
  payload->>'razorpaySubscriptionId',
  payload->>'internalNotes',
  payload->>'termsVersion',
  COALESCE(payload->>'plan', 'growth'),
  COALESCE(payload->>'status', 'trialing')::"TenantPlanStatus",
  (payload->>'trialEndsAt')::timestamptz AT TIME ZONE 'UTC',
  (payload->>'currentPeriodEnd')::timestamptz AT TIME ZONE 'UTC',
  (payload->>'pastDueSince')::timestamptz AT TIME ZONE 'UTC',
  (payload->>'termsAcceptedAt')::timestamptz AT TIME ZONE 'UTC',
  NULLIF(payload->'limitOverrides', 'null'::jsonb),
  ARRAY(SELECT jsonb_array_elements_text(COALESCE(NULLIF(payload->'featureOverrides', 'null'::jsonb), '[]'::jsonb))),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Tenant'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO departments (
  "id", "tenantId", "name", "code", "description", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'name',
  payload->>'code',
  payload->>'description',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Department'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO branches (
  "id", "tenantId", "name", "code", "departmentId", "totalYears", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'name',
  payload->>'code',
  payload->>'department',
  COALESCE((payload->>'totalYears')::integer, 4),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Branch'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO users (
  "id", "tenantId", "name", "password", "phone", "verifyTokenHash", "resetTokenHash", "departmentId", "email",
  "role", "status", "photo", "emailVerified", "verifyTokenExpires", "resetTokenExpires", "lastLoginAt",
  "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'name',
  payload->>'password',
  payload->>'phone',
  payload->>'verifyTokenHash',
  payload->>'resetTokenHash',
  payload->>'department',
  lower(trim(payload->>'email')),
  (payload->>'role')::"UserRole",
  COALESCE(payload->>'status','active')::"UserStatus",
  NULLIF(payload->'photo', 'null'::jsonb),
  COALESCE((payload->>'emailVerified')::boolean, true),
  (payload->>'verifyTokenExpires')::timestamptz AT TIME ZONE 'UTC',
  (payload->>'resetTokenExpires')::timestamptz AT TIME ZONE 'UTC',
  (payload->>'lastLoginAt')::timestamptz AT TIME ZONE 'UTC',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'User'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO students (
  "id", "tenantId", "userId", "branchId", "year", "semester", "admissionYear", "rollNumber", "section",
  "residence", "usesCollegeBus", "studentStatus", "fatherName", "motherName", "parentPhone", "createdAt",
  "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'user',
  payload->>'branch',
  (payload->>'year')::integer,
  (payload->>'semester')::integer,
  (payload->>'admissionYear')::integer,
  upper(trim(payload->>'rollNumber')),
  COALESCE(payload->>'section', 'A'),
  (payload->>'residence')::"StudentResidence",
  (payload->>'usesCollegeBus')::boolean,
  COALESCE(payload->>'studentStatus', 'active')::"StudentStatus",
  payload->>'fatherName',
  payload->>'motherName',
  payload->>'parentPhone',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Student'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO faculties (
  "id", "tenantId", "userId", "departmentId", "employeeId", "qualification", "bio", "experienceYears",
  "designation", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'user',
  payload->>'department',
  payload->>'employeeId',
  payload->>'qualification',
  payload->>'bio',
  (payload->>'experienceYears')::integer,
  COALESCE(payload->>'designation', 'Assistant Professor'),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Faculty'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO parent_children ("tenantId", "parentId", "studentId")
SELECT tenant_id, source_id, child
FROM historical_import_records
CROSS JOIN LATERAL jsonb_array_elements_text(COALESCE(NULLIF(payload->'children', 'null'::jsonb), '[]'::jsonb)) AS child
WHERE source_model = 'User' AND payload->>'role' = 'parent'
ON CONFLICT ("tenantId", "parentId", "studentId") DO NOTHING;

COMMIT;
