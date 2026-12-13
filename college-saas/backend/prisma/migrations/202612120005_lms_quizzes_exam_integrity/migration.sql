CREATE TABLE "digital_quizzes" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "courseId" VARCHAR(24) NOT NULL,
  "title" TEXT NOT NULL,
  "instructions" TEXT,
  "questions" JSONB NOT NULL,
  "published" BOOLEAN NOT NULL DEFAULT false,
  "maxAttempts" INTEGER NOT NULL DEFAULT 1,
  "createdById" VARCHAR(24) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "digital_quizzes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "digital_quizzes_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "digital_quizzes_course_fkey" FOREIGN KEY ("tenantId", "courseId") REFERENCES "digital_courses"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "digital_quizzes_tenantId_id_key" ON "digital_quizzes"("tenantId", "id");
CREATE INDEX "digital_quizzes_tenantId_courseId_published_idx" ON "digital_quizzes"("tenantId", "courseId", "published");

CREATE TABLE "digital_quiz_attempts" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "quizId" VARCHAR(24) NOT NULL,
  "studentId" VARCHAR(24) NOT NULL,
  "attempt" INTEGER NOT NULL,
  "answers" JSONB NOT NULL,
  "score" DOUBLE PRECISION NOT NULL,
  "maxScore" DOUBLE PRECISION NOT NULL,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "digital_quiz_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "digital_quiz_attempts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "digital_quiz_attempts_quiz_fkey" FOREIGN KEY ("tenantId", "quizId") REFERENCES "digital_quizzes"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "digital_quiz_attempts_student_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "digital_quiz_attempts_tenantId_id_key" ON "digital_quiz_attempts"("tenantId", "id");
CREATE UNIQUE INDEX "digital_quiz_attempts_tenantId_quizId_studentId_attempt_key" ON "digital_quiz_attempts"("tenantId", "quizId", "studentId", "attempt");
CREATE INDEX "digital_quiz_attempts_tenantId_studentId_quizId_submittedAt_idx" ON "digital_quiz_attempts"("tenantId", "studentId", "quizId", "submittedAt");

CREATE TABLE "exam_integrity_events" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "examId" VARCHAR(24) NOT NULL,
  "studentId" VARCHAR(24) NOT NULL,
  "eventType" TEXT NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "exam_integrity_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "exam_integrity_events_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "exam_integrity_events_exam_fkey" FOREIGN KEY ("tenantId", "examId") REFERENCES "online_exams"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "exam_integrity_events_student_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "exam_integrity_events_tenantId_id_key" ON "exam_integrity_events"("tenantId", "id");
CREATE INDEX "exam_integrity_events_tenantId_examId_studentId_occurredAt_idx" ON "exam_integrity_events"("tenantId", "examId", "studentId", "occurredAt");
