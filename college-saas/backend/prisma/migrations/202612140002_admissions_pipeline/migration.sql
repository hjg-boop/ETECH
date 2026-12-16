ALTER TABLE "admission_enquiries"
  ADD COLUMN "applicationNumber" TEXT,
  ADD COLUMN "applicationStatus" TEXT NOT NULL DEFAULT 'enquiry',
  ADD COLUMN "entranceScore" DECIMAL(7,2),
  ADD COLUMN "guardianName" TEXT,
  ADD COLUMN "parentPhone" TEXT,
  ADD COLUMN "applicationDocument" JSONB,
  ADD COLUMN "applicationTokenHash" TEXT,
  ADD COLUMN "applicationFeeAmount" DECIMAL(10,2),
  ADD COLUMN "applicationFeeStatus" TEXT NOT NULL DEFAULT 'not_required';

CREATE UNIQUE INDEX "admission_enquiries_tenantId_applicationNumber_key"
  ON "admission_enquiries"("tenantId", "applicationNumber");
CREATE INDEX "admission_enquiries_tenantId_applicationStatus_course_entranceScore_idx"
  ON "admission_enquiries"("tenantId", "applicationStatus", "course", "entranceScore");
CREATE UNIQUE INDEX "admission_enquiries_tenantId_id_key"
  ON "admission_enquiries"("tenantId", "id");
CREATE UNIQUE INDEX "admission_enquiries_tenantId_applicationTokenHash_key"
  ON "admission_enquiries"("tenantId", "applicationTokenHash");

CREATE TABLE "admission_payments" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "applicationId" VARCHAR(24) NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "razorpayOrderId" TEXT NOT NULL,
  "razorpayPaymentId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'created',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "admission_payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "admission_payments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "admission_payments_tenantId_applicationId_fkey" FOREIGN KEY ("tenantId", "applicationId") REFERENCES "admission_enquiries"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "admission_payments_razorpayOrderId_key" ON "admission_payments"("razorpayOrderId");
CREATE UNIQUE INDEX "admission_payments_razorpayPaymentId_key" ON "admission_payments"("razorpayPaymentId");
CREATE UNIQUE INDEX "admission_payments_tenantId_id_key" ON "admission_payments"("tenantId", "id");
CREATE INDEX "admission_payments_tenantId_applicationId_status_idx" ON "admission_payments"("tenantId", "applicationId", "status");
