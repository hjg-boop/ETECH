ALTER TABLE "branches"
  ADD COLUMN "programType" TEXT NOT NULL DEFAULT 'BTech',
  ADD COLUMN "termsPerYear" INTEGER NOT NULL DEFAULT 2;

ALTER TABLE "branches"
  ADD CONSTRAINT "branches_termsPerYear_check" CHECK ("termsPerYear" IN (1, 2, 3));

ALTER TABLE "fee_installments"
  ADD COLUMN "graceDays" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "fee_installments"
  ADD CONSTRAINT "fee_installments_graceDays_check" CHECK ("graceDays" >= 0 AND "graceDays" <= 90);

ALTER TABLE "fee_heads"
  ADD COLUMN "lateFinePerDay" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "fineCap" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "graceDays" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "fee_heads"
  ADD CONSTRAINT "fee_heads_fine_policy_check" CHECK ("lateFinePerDay" >= 0 AND "fineCap" >= 0 AND "graceDays" >= 0 AND "graceDays" <= 90);
