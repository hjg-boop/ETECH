-- CreateTable
CREATE TABLE "admission_enquiries" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "course" TEXT,
    "message" TEXT,
    "isParent" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'new',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admission_enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admission_enquiries_tenantId_status_createdAt_idx" ON "admission_enquiries"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "admission_enquiries_tenantId_phone_createdAt_idx" ON "admission_enquiries"("tenantId", "phone", "createdAt");

-- AddForeignKey
ALTER TABLE "admission_enquiries" ADD CONSTRAINT "admission_enquiries_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
