-- CreateTable
CREATE TABLE "faculty_payslips" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "facultyId" VARCHAR(24) NOT NULL,
    "month" VARCHAR(7) NOT NULL,
    "employeeName" TEXT NOT NULL,
    "employeeCode" TEXT NOT NULL,
    "basic" DECIMAL(12,2) NOT NULL,
    "allowances" DECIMAL(12,2) NOT NULL,
    "deductions" DECIMAL(12,2) NOT NULL,
    "netPay" DECIMAL(12,2) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "paymentReference" VARCHAR(120),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "faculty_payslips_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "faculty_payslips_tenantId_month_idx" ON "faculty_payslips"("tenantId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "faculty_payslips_tenantId_facultyId_month_key" ON "faculty_payslips"("tenantId", "facultyId", "month");

-- AddForeignKey
ALTER TABLE "faculty_payslips" ADD CONSTRAINT "faculty_payslips_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculty_payslips" ADD CONSTRAINT "faculty_payslips_tenantId_facultyId_fkey" FOREIGN KEY ("tenantId", "facultyId") REFERENCES "faculties"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
