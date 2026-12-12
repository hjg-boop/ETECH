CREATE TABLE "gst_sales_invoices" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "invoiceNumber" TEXT NOT NULL,
  "sellerGstin" TEXT NOT NULL,
  "recipientName" TEXT NOT NULL,
  "recipientGstin" TEXT,
  "sellerState" TEXT NOT NULL,
  "recipientState" TEXT NOT NULL,
  "supplyType" TEXT NOT NULL,
  "lines" JSONB NOT NULL,
  "taxableAmount" DECIMAL(12,2) NOT NULL,
  "cgstAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "sgstAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "igstAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "totalAmount" DECIMAL(12,2) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "issueDate" DATE NOT NULL,
  "createdById" VARCHAR(24) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gst_sales_invoices_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "gst_sales_invoices_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "gst_sales_invoices_tenantId_id_key" ON "gst_sales_invoices"("tenantId", "id");
CREATE UNIQUE INDEX "gst_sales_invoices_tenantId_invoiceNumber_key" ON "gst_sales_invoices"("tenantId", "invoiceNumber");
CREATE INDEX "gst_sales_invoices_tenantId_issueDate_status_idx" ON "gst_sales_invoices"("tenantId", "issueDate", "status");
