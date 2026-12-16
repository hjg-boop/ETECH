CREATE TABLE "fee_installments" (
  "id" VARCHAR(24) NOT NULL, "tenantId" VARCHAR(24) NOT NULL, "accountId" VARCHAR(24) NOT NULL,
  "studentId" VARCHAR(24) NOT NULL, "sequence" INTEGER NOT NULL, "dueDate" DATE NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL, "paidAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "lateFinePerDay" DECIMAL(12,2) NOT NULL DEFAULT 0, "fineCap" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "fineAccrued" DECIMAL(12,2) NOT NULL DEFAULT 0, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "fee_installments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fee_installments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_installments_tenantId_accountId_fkey" FOREIGN KEY ("tenantId","accountId") REFERENCES "student_fee_accounts"("tenantId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_installments_tenantId_studentId_fkey" FOREIGN KEY ("tenantId","studentId") REFERENCES "students"("tenantId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_installments_amounts_check" CHECK ("amount">0 AND "paidAmount">=0 AND "paidAmount"<="amount" AND "lateFinePerDay">>=0 AND "fineCap">>=0)
);
CREATE UNIQUE INDEX "fee_installments_tenantId_id_key" ON "fee_installments"("tenantId","id");
CREATE UNIQUE INDEX "fee_installments_tenantId_accountId_sequence_key" ON "fee_installments"("tenantId","accountId","sequence");
CREATE INDEX "fee_installments_tenantId_dueDate_idx" ON "fee_installments"("tenantId","dueDate");

CREATE TABLE "student_leave_requests" (
  "id" VARCHAR(24) NOT NULL, "tenantId" VARCHAR(24) NOT NULL, "studentId" VARCHAR(24) NOT NULL,
  "startDate" DATE NOT NULL, "endDate" DATE NOT NULL, "reason" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'parent_pending',
  "parentId" VARCHAR(24), "parentConfirmedAt" TIMESTAMP(3), "reviewedById" VARCHAR(24), "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT, "attendanceReflected" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "student_leave_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "student_leave_requests_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "student_leave_requests_tenantId_studentId_fkey" FOREIGN KEY ("tenantId","studentId") REFERENCES "students"("tenantId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "student_leave_dates_check" CHECK ("endDate">="startDate")
);
CREATE UNIQUE INDEX "student_leave_requests_tenantId_id_key" ON "student_leave_requests"("tenantId","id");
CREATE INDEX "student_leave_requests_tenantId_studentId_startDate_endDate_idx" ON "student_leave_requests"("tenantId","studentId","startDate","endDate");
CREATE INDEX "student_leave_requests_tenantId_status_createdAt_idx" ON "student_leave_requests"("tenantId","status","createdAt");

CREATE TABLE "parent_teacher_meetings" (
  "id" VARCHAR(24) NOT NULL, "tenantId" VARCHAR(24) NOT NULL, "studentId" VARCHAR(24) NOT NULL,
  "parentId" VARCHAR(24) NOT NULL, "facultyUserId" VARCHAR(24) NOT NULL, "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL, "topic" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'booked',
  "reminderSentAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "parent_teacher_meetings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "parent_teacher_meetings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "parent_teacher_meetings_tenantId_studentId_fkey" FOREIGN KEY ("tenantId","studentId") REFERENCES "students"("tenantId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "parent_teacher_meeting_time_check" CHECK ("endsAt">"startsAt")
);
CREATE UNIQUE INDEX "parent_teacher_meetings_tenantId_id_key" ON "parent_teacher_meetings"("tenantId","id");
CREATE INDEX "parent_teacher_meetings_tenantId_facultyUserId_startsAt_status_idx" ON "parent_teacher_meetings"("tenantId","facultyUserId","startsAt","status");
CREATE INDEX "parent_teacher_meetings_tenantId_parentId_startsAt_idx" ON "parent_teacher_meetings"("tenantId","parentId","startsAt");

CREATE TABLE "mentor_checkins" (
  "id" VARCHAR(24) NOT NULL, "tenantId" VARCHAR(24) NOT NULL, "studentId" VARCHAR(24) NOT NULL,
  "facultyUserId" VARCHAR(24) NOT NULL, "meetingAt" TIMESTAMP(3), "notes" TEXT NOT NULL,
  "riskLevel" TEXT NOT NULL DEFAULT 'normal', "followUpOn" DATE, "createdById" VARCHAR(24) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "mentor_checkins_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "mentor_checkins_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "mentor_checkins_tenantId_studentId_fkey" FOREIGN KEY ("tenantId","studentId") REFERENCES "students"("tenantId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "mentor_risk_level_check" CHECK ("riskLevel" IN ('normal','watch','urgent'))
);
CREATE UNIQUE INDEX "mentor_checkins_tenantId_id_key" ON "mentor_checkins"("tenantId","id");
CREATE INDEX "mentor_checkins_tenantId_studentId_createdAt_idx" ON "mentor_checkins"("tenantId","studentId","createdAt");
CREATE INDEX "mentor_checkins_tenantId_riskLevel_followUpOn_idx" ON "mentor_checkins"("tenantId","riskLevel","followUpOn");

CREATE TABLE "student_outpasses" (
  "id" VARCHAR(24) NOT NULL, "tenantId" VARCHAR(24) NOT NULL, "studentId" VARCHAR(24) NOT NULL,
  "parentId" VARCHAR(24) NOT NULL, "reason" TEXT NOT NULL, "destination" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL, "expectedReturn" TIMESTAMP(3) NOT NULL, "otpHash" TEXT NOT NULL,
  "otpExpiresAt" TIMESTAMP(3) NOT NULL, "otpAttempts" INTEGER NOT NULL DEFAULT 0, "status" TEXT NOT NULL DEFAULT 'parent_pending',
  "parentApprovedAt" TIMESTAMP(3), "checkedOutAt" TIMESTAMP(3), "checkedInAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "student_outpasses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "student_outpasses_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "student_outpasses_tenantId_studentId_fkey" FOREIGN KEY ("tenantId","studentId") REFERENCES "students"("tenantId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "student_outpass_time_check" CHECK ("expectedReturn">"startsAt")
);
CREATE UNIQUE INDEX "student_outpasses_tenantId_id_key" ON "student_outpasses"("tenantId","id");
CREATE INDEX "student_outpasses_tenantId_studentId_status_startsAt_idx" ON "student_outpasses"("tenantId","studentId","status","startsAt");
CREATE INDEX "student_outpasses_tenantId_status_startsAt_idx" ON "student_outpasses"("tenantId","status","startsAt");
