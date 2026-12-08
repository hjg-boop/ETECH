-- CreateTable
CREATE TABLE "employment_exits" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "kind" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'submitted',
    "reason" TEXT NOT NULL,
    "lastWorkingDay" DATE NOT NULL,
    "clearanceNote" TEXT,
    "preparedById" VARCHAR(24),
    "reviewedById" VARCHAR(24),
    "version" VARCHAR(24),
    "decisionNote" TEXT,
    "employeeName" TEXT NOT NULL,
    "components" JSONB,
    "net" DECIMAL(12,2),
    "paymentReference" TEXT,
    "closedAt" TIMESTAMP(3),
    "accessRevokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employment_exits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "employment_exits_tenantId_state_createdAt_idx" ON "employment_exits"("tenantId", "state", "createdAt");

-- CreateIndex
CREATE INDEX "employment_exits_tenantId_userId_idx" ON "employment_exits"("tenantId", "userId");

-- AddForeignKey
ALTER TABLE "employment_exits" ADD CONSTRAINT "employment_exits_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employment_exits" ADD CONSTRAINT "employment_exits_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;


CREATE UNIQUE INDEX "employment_exits_one_active" ON "employment_exits" ("tenantId","userId")
WHERE state NOT IN ('withdrawn','declined','closed');
