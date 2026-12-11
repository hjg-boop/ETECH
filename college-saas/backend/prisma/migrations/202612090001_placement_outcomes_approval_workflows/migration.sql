CREATE TABLE "placement_outcomes" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "studentId" VARCHAR(24) NOT NULL,
  "graduationYear" INTEGER NOT NULL,
  "outcome" TEXT NOT NULL DEFAULT 'seeking',
  "organization" TEXT,
  "jobTitle" TEXT,
  "industry" TEXT,
  "annualPackage" DECIMAL(12,2),
  "outcomeDate" DATE,
  "studyInstitution" TEXT,
  "verifiedAt" TIMESTAMP(3),
  "verifiedById" VARCHAR(24),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "placement_outcomes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "placement_outcomes_tenantId_id_key" UNIQUE ("tenantId", "id"),
  CONSTRAINT "placement_outcomes_tenantId_studentId_graduationYear_key" UNIQUE ("tenantId", "studentId", "graduationYear"),
  CONSTRAINT "placement_outcomes_outcome_check" CHECK ("outcome" IN ('seeking', 'internship', 'placed', 'higher_studies', 'entrepreneurship', 'not_seeking')),
  CONSTRAINT "placement_outcomes_graduationYear_check" CHECK ("graduationYear" BETWEEN 2000 AND 2200),
  CONSTRAINT "placement_outcomes_annualPackage_check" CHECK ("annualPackage" IS NULL OR "annualPackage" >= 0),
  CONSTRAINT "placement_outcomes_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "placement_outcomes_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "placement_outcomes_tenantId_graduationYear_outcome_idx" ON "placement_outcomes"("tenantId", "graduationYear", "outcome");

CREATE TABLE "approval_workflows" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "active" BOOLEAN NOT NULL DEFAULT true,
  "steps" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "approval_workflows_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "approval_workflows_tenantId_id_key" UNIQUE ("tenantId", "id"),
  CONSTRAINT "approval_workflows_tenantId_key_key" UNIQUE ("tenantId", "key"),
  CONSTRAINT "approval_workflows_key_check" CHECK ("key" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT "approval_workflows_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "approval_workflows_tenantId_active_name_idx" ON "approval_workflows"("tenantId", "active", "name");

CREATE TABLE "approval_cases" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "workflowId" VARCHAR(24) NOT NULL,
  "requesterId" VARCHAR(24) NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "currentStep" INTEGER NOT NULL DEFAULT 0,
  "stepsSnapshot" JSONB NOT NULL,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "approval_cases_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "approval_cases_tenantId_id_key" UNIQUE ("tenantId", "id"),
  CONSTRAINT "approval_cases_status_check" CHECK ("status" IN ('pending', 'approved', 'rejected', 'changes_requested')),
  CONSTRAINT "approval_cases_currentStep_check" CHECK ("currentStep" >= 0),
  CONSTRAINT "approval_cases_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "approval_cases_tenantId_workflowId_fkey" FOREIGN KEY ("tenantId", "workflowId") REFERENCES "approval_workflows"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "approval_cases_tenantId_requesterId_fkey" FOREIGN KEY ("tenantId", "requesterId") REFERENCES "users"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "approval_cases_tenantId_status_submittedAt_idx" ON "approval_cases"("tenantId", "status", "submittedAt");
CREATE INDEX "approval_cases_tenantId_requesterId_submittedAt_idx" ON "approval_cases"("tenantId", "requesterId", "submittedAt");

CREATE TABLE "approval_decisions" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "caseId" VARCHAR(24) NOT NULL,
  "reviewerId" VARCHAR(24) NOT NULL,
  "stepIndex" INTEGER NOT NULL,
  "action" TEXT NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "approval_decisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "approval_decisions_tenantId_id_key" UNIQUE ("tenantId", "id"),
  CONSTRAINT "approval_decisions_action_check" CHECK ("action" IN ('approve', 'reject', 'request_changes')),
  CONSTRAINT "approval_decisions_stepIndex_check" CHECK ("stepIndex" >= 0),
  CONSTRAINT "approval_decisions_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "approval_decisions_tenantId_caseId_fkey" FOREIGN KEY ("tenantId", "caseId") REFERENCES "approval_cases"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "approval_decisions_tenantId_reviewerId_fkey" FOREIGN KEY ("tenantId", "reviewerId") REFERENCES "users"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "approval_decisions_tenantId_caseId_stepIndex_idx" ON "approval_decisions"("tenantId", "caseId", "stepIndex");
