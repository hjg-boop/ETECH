-- Apply after the core import and earlier PostgreSQL backfills.
-- The normalized records retain legacy IDs, including nested fee heads and historical receipt references.
-- Existing destination records take precedence. Fix conflicting legacy rows before cutover.
BEGIN;

INSERT INTO sections (
  "id", "tenantId", "branchId", "year", "semester", "name", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'branch',
  (payload->>'year')::integer,
  (payload->>'semester')::integer,
  payload->>'name',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Section'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO attendance_sessions (
  "id", "tenantId", "subjectId", "branchId", "markedById", "year", "semester", "section", "date", "periodNumber",
  "records", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'subject',
  payload->>'branch',
  payload->>'markedBy',
  (payload->>'year')::integer,
  (payload->>'semester')::integer,
  COALESCE(payload->>'section', 'A'),
  ((payload->>'date')::timestamptz AT TIME ZONE 'UTC')::date,
  COALESCE((payload->>'periodNumber')::integer, 1),
  COALESCE(NULLIF(payload->'records', 'null'::jsonb), '[]'::jsonb),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Attendance'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO timetable_slots (
  "id", "tenantId", "subjectId", "branchId", "facultyId", "year", "semester", "periodNumber", "day", "startTime",
  "endTime", "room", "section", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'subject',
  payload->>'branch',
  payload->>'faculty',
  (payload->>'year')::integer,
  (payload->>'semester')::integer,
  (payload->>'periodNumber')::integer,
  payload->>'day',
  payload->>'startTime',
  payload->>'endTime',
  payload->>'room',
  COALESCE(payload->>'section', 'A'),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'TimetableSlot'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO exams (
  "id", "tenantId", "subjectId", "branchId", "createdById", "year", "semester", "name", "examType", "time",
  "room", "date", "durationMinutes", "maxMarks", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'subject',
  payload->>'branch',
  payload->>'createdBy',
  (payload->>'year')::integer,
  (payload->>'semester')::integer,
  payload->>'name',
  payload->>'examType',
  payload->>'time',
  payload->>'room',
  ((payload->>'date')::timestamptz AT TIME ZONE 'UTC')::date,
  COALESCE((payload->>'durationMinutes')::integer, 180),
  COALESCE((payload->>'maxMarks')::double precision, 100),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Exam'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO marks (
  "id", "tenantId", "studentId", "subjectId", "enteredById", "semester", "internal", "assignment", "lab",
  "examMarks", "total", "maxMarks", "grade", "gradePoints", "status", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'student',
  payload->>'subject',
  payload->>'enteredBy',
  (payload->>'semester')::integer,
  COALESCE((payload->>'internal')::double precision, 0),
  COALESCE((payload->>'assignment')::double precision, 0),
  COALESCE((payload->>'lab')::double precision, 0),
  COALESCE((payload->>'examMarks')::double precision, 0),
  COALESCE((payload->>'total')::double precision, 0),
  COALESCE((payload->>'maxMarks')::double precision, 100),
  payload->>'grade',
  (payload->>'gradePoints')::double precision,
  'published',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Marks'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO fee_heads (
  "id", "tenantId", "name", "academicYear", "category", "defaultAmount", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'name',
  payload->>'academicYear',
  COALESCE(payload->>'category', 'other'),
  (payload->>'defaultAmount')::numeric,
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'FeeHead'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO student_fee_accounts (
  "id", "tenantId", "studentId", "academicYear", "hostelOpted", "transportOpted", "totalAmount", "paidAmount",
  "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'student',
  payload->>'academicYear',
  COALESCE((payload->>'hostelOpted')::boolean, false),
  COALESCE((payload->>'transportOpted')::boolean, false),
  COALESCE((payload->>'totalAmount')::numeric, 0),
  COALESCE((payload->>'paidAmount')::numeric, 0),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'StudentFeeAccount'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO fee_account_heads (id, "tenantId", "accountId", category, label, amount, paid, "feeHeadId", "addedById", "createdAt", "updatedAt")
SELECT head->>'_id', archived.tenant_id, archived.source_id, head->>'category', head->>'label',
       (head->>'amount')::numeric, COALESCE((head->>'paid')::numeric, 0), head->>'feeHead', head->>'addedBy',
       COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
       COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records AS archived
CROSS JOIN LATERAL jsonb_array_elements(COALESCE(NULLIF(payload->'heads', 'null'::jsonb), '[]'::jsonb)) AS head
WHERE archived.source_model = 'StudentFeeAccount'
ON CONFLICT (id) DO NOTHING;

INSERT INTO payments (
  "id", "tenantId", "studentId", "accountId", "collectedById", "headId", "category", "feeHeadLabel",
  "transactionId", "receiptNumber", "academicYear", "receiptUrl", "receiptPublicId", "feeAmount", "balanceAfter",
  "amount", "paymentDate", "paymentMode", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'student',
  payload->>'account',
  payload->>'collectedBy',
  payload->>'headId',
  payload->>'category',
  payload->>'feeHeadLabel',
  payload->>'transactionId',
  payload->>'receiptNumber',
  payload->>'academicYear',
  payload->>'receiptUrl',
  payload->>'receiptPublicId',
  (payload->>'feeAmount')::numeric,
  (payload->>'balanceAfter')::numeric,
  (payload->>'amount')::numeric,
  COALESCE((payload->>'paymentDate')::timestamptz, source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(payload->>'paymentMode', 'Cash'),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Payment'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO payment_gateways (
  "id", "tenantId", "provider", "enabled", "keyId", "keySecretEnc", "webhookSecretEnc", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  COALESCE(payload->>'provider', 'razorpay'),
  COALESCE((payload->>'enabled')::boolean, false),
  payload->>'keyId',
  payload->>'keySecretEnc',
  payload->>'webhookSecretEnc',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'PaymentGateway'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO online_orders (
  "id", "tenantId", "studentId", "accountId", "paidById", "paymentRefId", "headId", "razorpayOrderId",
  "paymentId", "error", "headLabel", "amount", "status", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'student',
  payload->>'account',
  payload->>'paidBy',
  payload->>'paymentRef',
  payload->>'headId',
  payload->>'razorpayOrderId',
  payload->>'paymentId',
  payload->>'error',
  COALESCE(payload->>'headLabel', 'Fee'),
  (payload->>'amount')::numeric,
  COALESCE(payload->>'status', 'created')::"OnlineOrderStatus",
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'OnlineOrder'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO online_exams (
  "id", "tenantId", "subjectId", "branchId", "createdById", "title", "year", "semester", "questions",
  "durationMinutes", "startTime", "endTime", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'subject',
  payload->>'branch',
  payload->>'createdBy',
  payload->>'title',
  (payload->>'year')::integer,
  (payload->>'semester')::integer,
  COALESCE(NULLIF(payload->'questions', 'null'::jsonb), '[]'::jsonb),
  COALESCE((payload->>'durationMinutes')::integer, 30),
  (payload->>'startTime')::timestamptz AT TIME ZONE 'UTC',
  (payload->>'endTime')::timestamptz AT TIME ZONE 'UTC',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'OnlineExam'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO online_exam_submissions (
  "id", "tenantId", "examId", "studentId", "answers", "submittedAt", "score", "maxScore", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'exam',
  payload->>'student',
  COALESCE(NULLIF(payload->'answers', 'null'::jsonb), '[]'::jsonb),
  COALESCE((payload->>'submittedAt')::timestamptz, source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE((payload->>'score')::double precision, 0),
  COALESCE((payload->>'maxScore')::double precision, 0),
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'OnlineExamSubmission'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO certificates (
  "id", "tenantId", "studentId", "issuedById", "type", "certificateNumber", "purpose", "fileUrl", "publicId",
  "verificationCode", "issueDate", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'student',
  payload->>'issuedBy',
  payload->>'type',
  payload->>'certificateNumber',
  payload->>'purpose',
  payload->>'fileUrl',
  payload->>'publicId',
  payload->>'verificationCode',
  COALESCE((payload->>'issueDate')::timestamptz, source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Certificate'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO assignments (
  "id", "tenantId", "subjectId", "branchId", "createdById", "title", "description", "fileUrl", "publicId",
  "resourceType", "year", "semester", "section", "dueDate", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'subject',
  payload->>'branch',
  payload->>'createdBy',
  payload->>'title',
  payload->>'description',
  payload->>'fileUrl',
  payload->>'publicId',
  payload->>'resourceType',
  (payload->>'year')::integer,
  (payload->>'semester')::integer,
  COALESCE(payload->>'section', 'A'),
  (payload->>'dueDate')::timestamptz AT TIME ZONE 'UTC',
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'Assignment'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO assignment_submissions (
  "id", "tenantId", "assignmentId", "studentId", "fileUrl", "publicId", "resourceType", "feedback", "submittedAt",
  "status", "grade", "createdAt", "updatedAt"
)
SELECT
  source_id,
  tenant_id,
  payload->>'assignment',
  payload->>'student',
  payload->>'fileUrl',
  payload->>'publicId',
  payload->>'resourceType',
  payload->>'feedback',
  COALESCE((payload->>'submittedAt')::timestamptz, source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(payload->>'status', 'submitted'),
  (payload->>'grade')::double precision,
  COALESCE(source_created_at, now()) AT TIME ZONE 'UTC',
  COALESCE(source_updated_at, source_created_at, now()) AT TIME ZONE 'UTC'
FROM historical_import_records WHERE source_model = 'AssignmentSubmission'
ON CONFLICT ("id") DO NOTHING;

COMMIT;
