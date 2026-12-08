-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TenantPlanStatus" AS ENUM ('trialing', 'active', 'past_due', 'canceled', 'suspended');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('admin', 'hod', 'faculty', 'accountant', 'student', 'parent');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "StudentResidence" AS ENUM ('day_scholar', 'hosteller');

-- CreateEnum
CREATE TYPE "StudentStatus" AS ENUM ('active', 'alumni', 'detained', 'discontinued');

-- CreateEnum
CREATE TYPE "OnlineOrderStatus" AS ENUM ('created', 'processing', 'paid', 'failed');

-- CreateTable
CREATE TABLE "tenants" (
    "id" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "customDomain" TEXT,
    "ownerEmail" TEXT,
    "plan" TEXT NOT NULL DEFAULT 'trial',
    "status" "TenantPlanStatus" NOT NULL DEFAULT 'trialing',
    "trialEndsAt" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "pastDueSince" TIMESTAMP(3),
    "razorpaySubscriptionId" TEXT,
    "limitOverrides" JSONB,
    "featureOverrides" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "internalNotes" TEXT,
    "termsAcceptedAt" TIMESTAMP(3),
    "termsVersion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "departmentId" VARCHAR(24),
    "phone" TEXT,
    "emailVerified" BOOLEAN NOT NULL DEFAULT true,
    "verifyTokenHash" TEXT,
    "verifyTokenExpires" TIMESTAMP(3),
    "status" "UserStatus" NOT NULL DEFAULT 'active',
    "photo" JSONB,
    "lastLoginAt" TIMESTAMP(3),
    "resetTokenHash" TEXT,
    "resetTokenExpires" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branches" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "departmentId" VARCHAR(24) NOT NULL,
    "totalYears" INTEGER NOT NULL DEFAULT 4,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sections" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "branchId" VARCHAR(24) NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "students" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "rollNumber" TEXT NOT NULL,
    "branchId" VARCHAR(24) NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "section" TEXT NOT NULL DEFAULT 'A',
    "admissionYear" INTEGER,
    "residence" "StudentResidence",
    "usesCollegeBus" BOOLEAN,
    "fatherName" TEXT,
    "motherName" TEXT,
    "parentPhone" TEXT,
    "studentStatus" "StudentStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faculties" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "employeeId" TEXT NOT NULL,
    "departmentId" VARCHAR(24) NOT NULL,
    "designation" TEXT NOT NULL DEFAULT 'Assistant Professor',
    "qualification" TEXT,
    "experienceYears" INTEGER,
    "bio" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "faculties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parent_children" (
    "tenantId" VARCHAR(24) NOT NULL,
    "parentId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,

    CONSTRAINT "parent_children_pkey" PRIMARY KEY ("tenantId","parentId","studentId")
);

-- CreateTable
CREATE TABLE "subjects" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "subjectName" TEXT NOT NULL,
    "subjectCode" TEXT NOT NULL,
    "departmentId" VARCHAR(24) NOT NULL,
    "branchId" VARCHAR(24) NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "credits" INTEGER NOT NULL DEFAULT 3,
    "facultyId" VARCHAR(24),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faculty_assignments" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "facultyId" VARCHAR(24) NOT NULL,
    "departmentId" VARCHAR(24) NOT NULL,
    "branchId" VARCHAR(24) NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "section" TEXT NOT NULL,
    "subjectId" VARCHAR(24) NOT NULL,
    "assignedById" VARCHAR(24),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "faculty_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_sessions" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "subjectId" VARCHAR(24) NOT NULL,
    "branchId" VARCHAR(24) NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "section" TEXT NOT NULL DEFAULT 'A',
    "date" DATE NOT NULL,
    "periodNumber" INTEGER NOT NULL DEFAULT 1,
    "markedById" VARCHAR(24) NOT NULL,
    "records" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "timetable_slots" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "branchId" VARCHAR(24) NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "section" TEXT NOT NULL DEFAULT 'A',
    "day" TEXT NOT NULL,
    "periodNumber" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "subjectId" VARCHAR(24) NOT NULL,
    "facultyId" VARCHAR(24) NOT NULL,
    "room" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "timetable_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exams" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "examType" TEXT NOT NULL,
    "subjectId" VARCHAR(24) NOT NULL,
    "branchId" VARCHAR(24) NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "time" TEXT,
    "room" TEXT,
    "durationMinutes" INTEGER NOT NULL DEFAULT 180,
    "maxMarks" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "createdById" VARCHAR(24),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marks" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "subjectId" VARCHAR(24) NOT NULL,
    "semester" INTEGER NOT NULL,
    "internal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "assignment" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lab" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "examMarks" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "maxMarks" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "grade" TEXT,
    "gradePoints" DOUBLE PRECISION,
    "enteredById" VARCHAR(24),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_heads" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'other',
    "academicYear" TEXT NOT NULL,
    "defaultAmount" DECIMAL(12,2) NOT NULL,
    "createdById" VARCHAR(24),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fee_heads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_fee_accounts" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "academicYear" TEXT NOT NULL,
    "hostelOpted" BOOLEAN NOT NULL DEFAULT false,
    "transportOpted" BOOLEAN NOT NULL DEFAULT false,
    "totalAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "paidAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_fee_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_account_heads" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "accountId" VARCHAR(24) NOT NULL,
    "category" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "paid" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "feeHeadId" VARCHAR(24),
    "addedById" VARCHAR(24),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fee_account_heads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "accountId" VARCHAR(24) NOT NULL,
    "headId" VARCHAR(24) NOT NULL,
    "category" TEXT NOT NULL,
    "feeHeadLabel" TEXT NOT NULL,
    "feeAmount" DECIMAL(12,2),
    "balanceAfter" DECIMAL(12,2),
    "amount" DECIMAL(12,2) NOT NULL,
    "paymentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paymentMode" TEXT NOT NULL DEFAULT 'Cash',
    "transactionId" TEXT,
    "receiptNumber" TEXT NOT NULL,
    "academicYear" TEXT NOT NULL,
    "collectedById" VARCHAR(24) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_gateways" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'razorpay',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "keyId" TEXT,
    "keySecretEnc" TEXT,
    "webhookSecretEnc" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_gateways_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "online_orders" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "accountId" VARCHAR(24) NOT NULL,
    "headId" VARCHAR(24) NOT NULL,
    "headLabel" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "razorpayOrderId" TEXT NOT NULL,
    "status" "OnlineOrderStatus" NOT NULL DEFAULT 'created',
    "paymentId" TEXT,
    "paymentRefId" VARCHAR(24),
    "paidById" VARCHAR(24) NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "online_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24),
    "userName" TEXT,
    "role" TEXT,
    "action" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "meta" JSONB,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "tenants_customDomain_key" ON "tenants"("customDomain");

-- CreateIndex
CREATE UNIQUE INDEX "tenants_razorpaySubscriptionId_key" ON "tenants"("razorpaySubscriptionId");

-- CreateIndex
CREATE INDEX "users_tenantId_role_status_idx" ON "users"("tenantId", "role", "status");

-- CreateIndex
CREATE INDEX "users_tenantId_name_idx" ON "users"("tenantId", "name");

-- CreateIndex
CREATE INDEX "users_tenantId_departmentId_idx" ON "users"("tenantId", "departmentId");

-- CreateIndex
CREATE INDEX "users_tenantId_role_phone_idx" ON "users"("tenantId", "role", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "users_tenantId_email_key" ON "users"("tenantId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "users_tenantId_id_key" ON "users"("tenantId", "id");

-- CreateIndex
CREATE INDEX "departments_tenantId_name_idx" ON "departments"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "departments_tenantId_code_key" ON "departments"("tenantId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "departments_tenantId_id_key" ON "departments"("tenantId", "id");

-- CreateIndex
CREATE INDEX "branches_tenantId_departmentId_idx" ON "branches"("tenantId", "departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "branches_tenantId_code_departmentId_key" ON "branches"("tenantId", "code", "departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "branches_tenantId_id_key" ON "branches"("tenantId", "id");

-- CreateIndex
CREATE INDEX "sections_tenantId_branchId_idx" ON "sections"("tenantId", "branchId");

-- CreateIndex
CREATE UNIQUE INDEX "sections_tenantId_branchId_year_semester_name_key" ON "sections"("tenantId", "branchId", "year", "semester", "name");

-- CreateIndex
CREATE INDEX "students_tenantId_branchId_semester_section_idx" ON "students"("tenantId", "branchId", "semester", "section");

-- CreateIndex
CREATE UNIQUE INDEX "students_tenantId_userId_key" ON "students"("tenantId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "students_tenantId_rollNumber_key" ON "students"("tenantId", "rollNumber");

-- CreateIndex
CREATE UNIQUE INDEX "students_tenantId_id_key" ON "students"("tenantId", "id");

-- CreateIndex
CREATE INDEX "faculties_tenantId_departmentId_idx" ON "faculties"("tenantId", "departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "faculties_tenantId_userId_key" ON "faculties"("tenantId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "faculties_tenantId_employeeId_key" ON "faculties"("tenantId", "employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "faculties_tenantId_id_key" ON "faculties"("tenantId", "id");

-- CreateIndex
CREATE INDEX "parent_children_tenantId_studentId_idx" ON "parent_children"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "subjects_tenantId_departmentId_branchId_year_semester_idx" ON "subjects"("tenantId", "departmentId", "branchId", "year", "semester");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_tenantId_id_key" ON "subjects"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_tenantId_subjectCode_branchId_semester_key" ON "subjects"("tenantId", "subjectCode", "branchId", "semester");

-- CreateIndex
CREATE INDEX "faculty_assignments_tenantId_branchId_year_semester_section_idx" ON "faculty_assignments"("tenantId", "branchId", "year", "semester", "section", "subjectId");

-- CreateIndex
CREATE INDEX "faculty_assignments_tenantId_facultyId_idx" ON "faculty_assignments"("tenantId", "facultyId");

-- CreateIndex
CREATE UNIQUE INDEX "faculty_assignments_tenantId_id_key" ON "faculty_assignments"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "faculty_assignments_tenantId_facultyId_subjectId_branchId_y_key" ON "faculty_assignments"("tenantId", "facultyId", "subjectId", "branchId", "year", "semester", "section");

-- CreateIndex
CREATE INDEX "attendance_sessions_tenantId_branchId_year_semester_section_idx" ON "attendance_sessions"("tenantId", "branchId", "year", "semester", "section", "date");

-- CreateIndex
CREATE INDEX "attendance_sessions_tenantId_markedById_date_idx" ON "attendance_sessions"("tenantId", "markedById", "date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_sessions_tenantId_branchId_year_semester_section_key" ON "attendance_sessions"("tenantId", "branchId", "year", "semester", "section", "subjectId", "date", "periodNumber");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_sessions_tenantId_id_key" ON "attendance_sessions"("tenantId", "id");

-- CreateIndex
CREATE INDEX "timetable_slots_tenantId_facultyId_day_idx" ON "timetable_slots"("tenantId", "facultyId", "day");

-- CreateIndex
CREATE INDEX "timetable_slots_tenantId_branchId_year_semester_section_idx" ON "timetable_slots"("tenantId", "branchId", "year", "semester", "section");

-- CreateIndex
CREATE UNIQUE INDEX "timetable_slots_tenantId_branchId_year_semester_section_day_key" ON "timetable_slots"("tenantId", "branchId", "year", "semester", "section", "day", "periodNumber");

-- CreateIndex
CREATE UNIQUE INDEX "timetable_slots_tenantId_id_key" ON "timetable_slots"("tenantId", "id");

-- CreateIndex
CREATE INDEX "exams_tenantId_branchId_year_semester_date_idx" ON "exams"("tenantId", "branchId", "year", "semester", "date");

-- CreateIndex
CREATE INDEX "exams_tenantId_subjectId_date_idx" ON "exams"("tenantId", "subjectId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "exams_tenantId_id_key" ON "exams"("tenantId", "id");

-- CreateIndex
CREATE INDEX "marks_tenantId_studentId_semester_idx" ON "marks"("tenantId", "studentId", "semester");

-- CreateIndex
CREATE INDEX "marks_tenantId_subjectId_semester_idx" ON "marks"("tenantId", "subjectId", "semester");

-- CreateIndex
CREATE UNIQUE INDEX "marks_tenantId_studentId_subjectId_semester_key" ON "marks"("tenantId", "studentId", "subjectId", "semester");

-- CreateIndex
CREATE UNIQUE INDEX "marks_tenantId_id_key" ON "marks"("tenantId", "id");

-- CreateIndex
CREATE INDEX "fee_heads_tenantId_academicYear_category_idx" ON "fee_heads"("tenantId", "academicYear", "category");

-- CreateIndex
CREATE UNIQUE INDEX "fee_heads_tenantId_id_key" ON "fee_heads"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "fee_heads_tenantId_name_academicYear_key" ON "fee_heads"("tenantId", "name", "academicYear");

-- CreateIndex
CREATE INDEX "student_fee_accounts_tenantId_academicYear_idx" ON "student_fee_accounts"("tenantId", "academicYear");

-- CreateIndex
CREATE UNIQUE INDEX "student_fee_accounts_tenantId_id_key" ON "student_fee_accounts"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "student_fee_accounts_tenantId_studentId_academicYear_key" ON "student_fee_accounts"("tenantId", "studentId", "academicYear");

-- CreateIndex
CREATE INDEX "fee_account_heads_tenantId_accountId_idx" ON "fee_account_heads"("tenantId", "accountId");

-- CreateIndex
CREATE UNIQUE INDEX "fee_account_heads_tenantId_id_key" ON "fee_account_heads"("tenantId", "id");

-- CreateIndex
CREATE INDEX "payments_tenantId_studentId_createdAt_idx" ON "payments"("tenantId", "studentId", "createdAt");

-- CreateIndex
CREATE INDEX "payments_tenantId_academicYear_category_idx" ON "payments"("tenantId", "academicYear", "category");

-- CreateIndex
CREATE INDEX "payments_tenantId_paymentDate_idx" ON "payments"("tenantId", "paymentDate");

-- CreateIndex
CREATE UNIQUE INDEX "payments_tenantId_id_key" ON "payments"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_tenantId_receiptNumber_key" ON "payments"("tenantId", "receiptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "payment_gateways_tenantId_key" ON "payment_gateways"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "online_orders_razorpayOrderId_key" ON "online_orders"("razorpayOrderId");

-- CreateIndex
CREATE INDEX "online_orders_tenantId_studentId_createdAt_idx" ON "online_orders"("tenantId", "studentId", "createdAt");

-- CreateIndex
CREATE INDEX "online_orders_tenantId_status_createdAt_idx" ON "online_orders"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "online_orders_tenantId_id_key" ON "online_orders"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "online_orders_tenantId_paymentRefId_key" ON "online_orders"("tenantId", "paymentRefId");

-- CreateIndex
CREATE UNIQUE INDEX "online_orders_tenantId_paymentId_key" ON "online_orders"("tenantId", "paymentId");

-- CreateIndex
CREATE INDEX "audit_logs_tenantId_createdAt_idx" ON "audit_logs"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_tenantId_module_createdAt_idx" ON "audit_logs"("tenantId", "module", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_tenantId_entityType_entityId_idx" ON "audit_logs"("tenantId", "entityType", "entityId");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_tenantId_departmentId_fkey" FOREIGN KEY ("tenantId", "departmentId") REFERENCES "departments"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_tenantId_departmentId_fkey" FOREIGN KEY ("tenantId", "departmentId") REFERENCES "departments"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sections" ADD CONSTRAINT "sections_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sections" ADD CONSTRAINT "sections_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "branches"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "branches"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculties" ADD CONSTRAINT "faculties_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculties" ADD CONSTRAINT "faculties_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculties" ADD CONSTRAINT "faculties_tenantId_departmentId_fkey" FOREIGN KEY ("tenantId", "departmentId") REFERENCES "departments"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_children" ADD CONSTRAINT "parent_children_tenantId_parentId_fkey" FOREIGN KEY ("tenantId", "parentId") REFERENCES "users"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_children" ADD CONSTRAINT "parent_children_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_tenantId_departmentId_fkey" FOREIGN KEY ("tenantId", "departmentId") REFERENCES "departments"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "branches"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_tenantId_facultyId_fkey" FOREIGN KEY ("tenantId", "facultyId") REFERENCES "faculties"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculty_assignments" ADD CONSTRAINT "faculty_assignments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculty_assignments" ADD CONSTRAINT "faculty_assignments_tenantId_facultyId_fkey" FOREIGN KEY ("tenantId", "facultyId") REFERENCES "faculties"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculty_assignments" ADD CONSTRAINT "faculty_assignments_tenantId_departmentId_fkey" FOREIGN KEY ("tenantId", "departmentId") REFERENCES "departments"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculty_assignments" ADD CONSTRAINT "faculty_assignments_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "branches"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculty_assignments" ADD CONSTRAINT "faculty_assignments_tenantId_subjectId_fkey" FOREIGN KEY ("tenantId", "subjectId") REFERENCES "subjects"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculty_assignments" ADD CONSTRAINT "faculty_assignments_tenantId_assignedById_fkey" FOREIGN KEY ("tenantId", "assignedById") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_tenantId_subjectId_fkey" FOREIGN KEY ("tenantId", "subjectId") REFERENCES "subjects"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "branches"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_tenantId_markedById_fkey" FOREIGN KEY ("tenantId", "markedById") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "branches"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_tenantId_subjectId_fkey" FOREIGN KEY ("tenantId", "subjectId") REFERENCES "subjects"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_tenantId_facultyId_fkey" FOREIGN KEY ("tenantId", "facultyId") REFERENCES "faculties"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_tenantId_subjectId_fkey" FOREIGN KEY ("tenantId", "subjectId") REFERENCES "subjects"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "branches"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_tenantId_createdById_fkey" FOREIGN KEY ("tenantId", "createdById") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marks" ADD CONSTRAINT "marks_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marks" ADD CONSTRAINT "marks_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marks" ADD CONSTRAINT "marks_tenantId_subjectId_fkey" FOREIGN KEY ("tenantId", "subjectId") REFERENCES "subjects"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marks" ADD CONSTRAINT "marks_tenantId_enteredById_fkey" FOREIGN KEY ("tenantId", "enteredById") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_heads" ADD CONSTRAINT "fee_heads_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_heads" ADD CONSTRAINT "fee_heads_tenantId_createdById_fkey" FOREIGN KEY ("tenantId", "createdById") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_fee_accounts" ADD CONSTRAINT "student_fee_accounts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_fee_accounts" ADD CONSTRAINT "student_fee_accounts_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_account_heads" ADD CONSTRAINT "fee_account_heads_tenantId_accountId_fkey" FOREIGN KEY ("tenantId", "accountId") REFERENCES "student_fee_accounts"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_account_heads" ADD CONSTRAINT "fee_account_heads_tenantId_feeHeadId_fkey" FOREIGN KEY ("tenantId", "feeHeadId") REFERENCES "fee_heads"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_account_heads" ADD CONSTRAINT "fee_account_heads_tenantId_addedById_fkey" FOREIGN KEY ("tenantId", "addedById") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_tenantId_accountId_fkey" FOREIGN KEY ("tenantId", "accountId") REFERENCES "student_fee_accounts"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_tenantId_headId_fkey" FOREIGN KEY ("tenantId", "headId") REFERENCES "fee_account_heads"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_tenantId_collectedById_fkey" FOREIGN KEY ("tenantId", "collectedById") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_gateways" ADD CONSTRAINT "payment_gateways_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_orders" ADD CONSTRAINT "online_orders_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_orders" ADD CONSTRAINT "online_orders_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_orders" ADD CONSTRAINT "online_orders_tenantId_accountId_fkey" FOREIGN KEY ("tenantId", "accountId") REFERENCES "student_fee_accounts"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_orders" ADD CONSTRAINT "online_orders_tenantId_paymentRefId_fkey" FOREIGN KEY ("tenantId", "paymentRefId") REFERENCES "payments"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_orders" ADD CONSTRAINT "online_orders_tenantId_paidById_fkey" FOREIGN KEY ("tenantId", "paidById") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
