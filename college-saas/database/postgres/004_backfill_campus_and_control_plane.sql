-- Run after the core import and archive, on the same PostgreSQL schema as Prisma.
-- Source records keep their IDs. Existing PostgreSQL rows take precedence on reruns.
-- Invalid references or conflicting business keys abort the whole transaction.
BEGIN;

INSERT INTO college_settings (
  "tenantId", "collegeName", "address", "email", "phone", "currentAcademicYear", "logo", "lowAttendanceThreshold",
  "site", "alerts", "createdAt", "updatedAt"
)
SELECT
  tenant_id,
  payload->>'collegeName',
  payload->>'address',
  payload->>'email',
  payload->>'phone',
  payload->>'currentAcademicYear',
  NULLIF(payload->'logo', 'null'::jsonb),
  COALESCE((payload->>'lowAttendanceThreshold')::double precision, 75),
  COALESCE(NULLIF(payload->'site', 'null'::jsonb), '{}'::jsonb),
  COALESCE(NULLIF(payload->'alerts', 'null'::jsonb), '{}'::jsonb),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'CollegeSettings'
ON CONFLICT ("tenantId") DO NOTHING;

INSERT INTO platform_admins (
  "id", "name", "email", "password", "createdAt", "updatedAt"
)
SELECT
  source_id,
  payload->>'name',
  lower(trim(payload->>'email')),
  payload->>'password',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'PlatformAdmin'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO platform_audits (
  "id", "admin", "action", "tenantId", "tenantSlug", "tenantName", "detail", "createdAt"
)
SELECT
  source_id,
  payload->>'admin',
  payload->>'action',
  payload->>'tenantId',
  payload->>'tenantSlug',
  payload->>'tenantName',
  NULLIF(payload->'detail', 'null'::jsonb),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'PlatformAudit'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO billing_events (
  "eventId", "tenantId", "type", "createdAt"
)
SELECT
  payload->>'eventId',
  payload->>'tenantId',
  payload->>'type',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'BillingEvent'
ON CONFLICT ("eventId") DO NOTHING;

INSERT INTO message_deliveries (
  "id", "tenantId", "channel", "to", "event", "status", "provider", "error", "createdAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'channel',
  payload->>'to',
  payload->>'event',
  payload->>'status',
  payload->>'provider',
  payload->>'error',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'MessageLog'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO subjects (
  "id", "tenantId", "subjectName", "subjectCode", "departmentId", "branchId", "facultyId", "year", "semester",
  "credits", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'subjectName',
  payload->>'subjectCode',
  payload->>'department',
  payload->>'branch',
  payload->>'faculty',
  (payload->>'year')::integer,
  (payload->>'semester')::integer,
  COALESCE((payload->>'credits')::integer, 3),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Subject'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO faculty_assignments (
  "id", "tenantId", "facultyId", "departmentId", "branchId", "subjectId", "assignedById", "year", "semester",
  "section", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'faculty',
  payload->>'department',
  payload->>'branch',
  payload->>'subject',
  payload->>'assignedBy',
  (payload->>'year')::integer,
  (payload->>'semester')::integer,
  payload->>'section',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'FacultyAssignment'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO hostels (
  "id", "tenantId", "name", "type", "warden", "wardenPhone", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'name',
  payload->>'type',
  payload->>'warden',
  payload->>'wardenPhone',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Hostel'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO hostel_rooms (id, "tenantId", "hostelId", "roomNumber", capacity)
SELECT room->>'_id', archived.tenant_id, archived.source_id, room->>'roomNumber',
       COALESCE((room->>'capacity')::integer, 2)
FROM historical_import_records AS archived
CROSS JOIN LATERAL jsonb_array_elements(COALESCE(NULLIF(payload->'rooms', 'null'::jsonb), '[]'::jsonb)) AS room
WHERE archived.source_model = 'Hostel'
ON CONFLICT (id) DO NOTHING;

INSERT INTO hostel_occupancies ("tenantId", "roomId", "studentId")
SELECT archived.tenant_id, room->>'_id', occupant
FROM historical_import_records AS archived
CROSS JOIN LATERAL jsonb_array_elements(COALESCE(NULLIF(payload->'rooms', 'null'::jsonb), '[]'::jsonb)) AS room
CROSS JOIN LATERAL jsonb_array_elements_text(COALESCE(NULLIF(room->'occupants', 'null'::jsonb), '[]'::jsonb)) AS occupant
WHERE archived.source_model = 'Hostel'
ON CONFLICT ("tenantId", "roomId", "studentId") DO NOTHING;

INSERT INTO hostel_complaints (
  "id", "tenantId", "studentId", "hostelId", "subject", "description", "status", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'student',
  payload->>'hostel',
  payload->>'subject',
  payload->>'description',
  COALESCE(payload->>'status', 'open'),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'HostelComplaint'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO library_books (
  "id", "tenantId", "title", "author", "isbn", "category", "shelfLocation", "totalCopies", "availableCopies",
  "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'title',
  payload->>'author',
  payload->>'isbn',
  payload->>'category',
  payload->>'shelfLocation',
  COALESCE((payload->>'totalCopies')::integer, 1),
  COALESCE((payload->>'availableCopies')::integer, 1),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'LibraryBook'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO library_issues (
  "id", "tenantId", "bookId", "studentId", "issueDate", "dueDate", "returnDate", "status", "createdAt",
  "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'book',
  payload->>'student',
  COALESCE((payload->>'issueDate')::timestamptz, source_created_at, now()) AT TIME ZONE 'UTC',
  (payload->>'dueDate')::timestamptz AT TIME ZONE 'UTC',
  (payload->>'returnDate')::timestamptz AT TIME ZONE 'UTC',
  COALESCE(payload->>'status', 'issued'),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'LibraryIssue'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO buses (
  "id", "tenantId", "busNumber", "routeName", "driverName", "driverPhone", "trackKeyHash", "capacity", "stops",
  "active", "tripActive", "tripStartedAt", "lastLocation", "lastPingAt", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'busNumber',
  payload->>'routeName',
  payload->>'driverName',
  payload->>'driverPhone',
  payload->>'trackKeyHash',
  COALESCE((payload->>'capacity')::integer, 40),
  COALESCE(NULLIF(payload->'stops', 'null'::jsonb), '[]'::jsonb),
  COALESCE((payload->>'active')::boolean, true),
  COALESCE((payload->>'tripActive')::boolean, false),
  (payload->>'tripStartedAt')::timestamptz AT TIME ZONE 'UTC',
  NULLIF(payload->'lastLocation', 'null'::jsonb),
  (payload#>>'{lastLocation,at}')::timestamptz AT TIME ZONE 'UTC',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Bus'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO transport_allocations (
  "id", "tenantId", "studentId", "busId", "stop", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'student',
  payload->>'bus',
  payload->>'stop',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'TransportAllocation'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO mid_results (
  "id", "tenantId", "studentId", "subjectId", "semester", "examType", "marks", "maxMarks", "absent", "grade",
  "gradePoints", "enteredById", "source", "status", "publishedById", "publishedAt", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'student',
  payload->>'subject',
  (payload->>'semester')::integer,
  payload->>'examType',
  (payload->>'marks')::double precision,
  (payload->>'maxMarks')::double precision,
  COALESCE((payload->>'absent')::boolean, false),
  payload->>'grade',
  (payload->>'gradePoints')::double precision,
  payload->>'enteredBy',
  COALESCE(payload->>'source', 'manual'),
  COALESCE(payload->>'status', 'published'),
  payload->>'publishedBy',
  (payload->>'publishedAt')::timestamptz AT TIME ZONE 'UTC',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'MidResult'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO notifications (
  "id", "tenantId", "userId", "title", "message", "type", "link", "read", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'user',
  payload->>'title',
  payload->>'message',
  COALESCE(payload->>'type', 'system'),
  payload->>'link',
  COALESCE((payload->>'read')::boolean, false),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Notification'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO admission_enquiries (
  id, "tenantId", name, phone, email, course, message, "isParent", status, notes, "createdAt", "updatedAt"
)
SELECT source_id, tenant_id, payload->>'name', payload->>'phone', payload->>'email', payload->>'course',
       payload->>'message', COALESCE((payload->>'isParent')::boolean, false),
       COALESCE(payload->>'status', 'new'), payload->>'notes',
       COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
       COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'AdmissionEnquiry'
ON CONFLICT (id) DO NOTHING;

COMMIT;
