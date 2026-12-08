-- CreateTable
CREATE TABLE "employment_actions" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "previousId" VARCHAR(24),
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "startsOn" DATE,
    "endsOn" DATE,
    "probationUntil" DATE,
    "outcome" TEXT,
    "reference" TEXT NOT NULL,
    "notes" TEXT NOT NULL,
    "proposedById" VARCHAR(24) NOT NULL,
    "reviewedById" VARCHAR(24),
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employment_actions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "employment_actions_tenantId_userId_status_createdAt_idx" ON "employment_actions"("tenantId", "userId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "employment_actions_tenantId_status_createdAt_idx" ON "employment_actions"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "employment_actions_tenantId_status_endsOn_idx" ON "employment_actions"("tenantId", "status", "endsOn");

-- CreateIndex
CREATE UNIQUE INDEX "employment_actions_tenantId_userId_id_key" ON "employment_actions"("tenantId", "userId", "id");

-- AddForeignKey
ALTER TABLE "employment_actions" ADD CONSTRAINT "employment_actions_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employment_actions" ADD CONSTRAINT "employment_actions_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employment_actions" ADD CONSTRAINT "employment_actions_tenantId_userId_previousId_fkey" FOREIGN KEY ("tenantId", "userId", "previousId") REFERENCES "employment_actions"("tenantId", "userId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;


-- Keep only one pending proposal per employee, even across concurrent requests.
CREATE UNIQUE INDEX "employment_actions_pending_employee_idx"
  ON "employment_actions" ("tenantId", "userId") WHERE status = 'submitted';
