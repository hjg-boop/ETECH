ALTER TYPE "StaffWorkspace" ADD VALUE IF NOT EXISTS 'canteen_staff';
CREATE TABLE "canteen_settings" (
 "tenantId" VARCHAR(24) PRIMARY KEY REFERENCES "tenants"("id") ON DELETE RESTRICT,
 "walletEnabled" BOOLEAN NOT NULL DEFAULT false, "minTopupPaise" INTEGER NOT NULL DEFAULT 1000,
 "maxTopupPaise" INTEGER NOT NULL DEFAULT 500000, "maxDailyPaise" INTEGER NOT NULL DEFAULT 100000,
 "lowBalancePaise" INTEGER NOT NULL DEFAULT 10000, "staffDeductionEnabled" BOOLEAN NOT NULL DEFAULT false,
 "alertsEnabled" BOOLEAN NOT NULL DEFAULT false, "updatedAt" TIMESTAMP(3) NOT NULL,
 CHECK ("minTopupPaise">0 AND "maxTopupPaise">="minTopupPaise" AND "maxDailyPaise">0 AND "lowBalancePaise">=0)
);
CREATE TABLE "wallets" (
 "id" VARCHAR(24) PRIMARY KEY, "tenantId" VARCHAR(24) NOT NULL, "studentId" VARCHAR(24) NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'active', "balancePaise" INTEGER NOT NULL DEFAULT 0,
 "dailyLimitPaise" INTEGER, "parentLimitPaise" INTEGER, "lowBalancePaise" INTEGER NOT NULL DEFAULT 10000,
 "blockedCategories" JSONB NOT NULL DEFAULT '[]', "parentAlerts" BOOLEAN NOT NULL DEFAULT false,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 UNIQUE ("tenantId","id"), UNIQUE ("tenantId","studentId"),
 FOREIGN KEY ("tenantId","studentId") REFERENCES "students"("tenantId","id") ON DELETE RESTRICT,
 CHECK ("balancePaise">=0 AND ("dailyLimitPaise" IS NULL OR "dailyLimitPaise">0) AND ("parentLimitPaise" IS NULL OR "parentLimitPaise">0))
);
CREATE TABLE "wallet_transactions" (
 "id" VARCHAR(24) PRIMARY KEY, "tenantId" VARCHAR(24) NOT NULL, "walletId" VARCHAR(24) NOT NULL,
 "type" TEXT NOT NULL, "amountPaise" INTEGER NOT NULL, "balanceAfterPaise" INTEGER NOT NULL DEFAULT 0,
 "reference" TEXT NOT NULL, "idempotencyKey" TEXT NOT NULL, "orderId" VARCHAR(24), "createdById" VARCHAR(24),
 "note" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("tenantId","idempotencyKey"),
 FOREIGN KEY ("tenantId","walletId") REFERENCES "wallets"("tenantId","id") ON DELETE RESTRICT,
 CHECK ("balanceAfterPaise">=0 AND (("type" IN ('topup','refund') AND "amountPaise">0)
 OR ("type"='purchase' AND "amountPaise"<0) OR ("type" IN ('adjustment','reversal') AND "amountPaise"<>0)))
);
CREATE INDEX ON "wallet_transactions" ("tenantId","walletId","createdAt");
CREATE FUNCTION wallet_apply_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Wallet ledger is append-only'; END IF;
 UPDATE wallets SET "balancePaise" = "balancePaise" + NEW."amountPaise", "updatedAt" = CURRENT_TIMESTAMP
 WHERE "tenantId"=NEW."tenantId" AND id=NEW."walletId" AND "balancePaise"::bigint + NEW."amountPaise" BETWEEN 0 AND 1000000000
 RETURNING "balancePaise" INTO NEW."balanceAfterPaise";
 IF NOT FOUND THEN RAISE EXCEPTION 'Wallet balance unavailable or outside limits'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER wallet_ledger_apply BEFORE INSERT OR UPDATE OR DELETE ON "wallet_transactions"
 FOR EACH ROW EXECUTE FUNCTION wallet_apply_ledger();
CREATE TABLE "canteen_topups" (
 "id" VARCHAR(24) PRIMARY KEY, "tenantId" VARCHAR(24) NOT NULL, "walletId" VARCHAR(24) NOT NULL,
 "requestKey" TEXT NOT NULL, "amountPaise" INTEGER NOT NULL CHECK ("amountPaise">0),
 "providerOrderId" TEXT UNIQUE, "providerPaymentId" TEXT UNIQUE, "status" TEXT NOT NULL DEFAULT 'creating',
 "createdById" VARCHAR(24) NOT NULL, "refundId" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL, UNIQUE ("tenantId","id"), UNIQUE ("tenantId","requestKey"),
 FOREIGN KEY ("tenantId","walletId") REFERENCES "wallets"("tenantId","id") ON DELETE RESTRICT
);
CREATE INDEX ON "canteen_topups" ("tenantId","walletId","createdAt");
CREATE TABLE "canteen_slots" (
 "id" VARCHAR(24) PRIMARY KEY, "tenantId" VARCHAR(24) NOT NULL REFERENCES "tenants"("id"),
 "label" TEXT NOT NULL, "startsAt" TIMESTAMP(3) NOT NULL, "endsAt" TIMESTAMP(3) NOT NULL,
 "capacity" INTEGER NOT NULL CHECK ("capacity">0), "active" BOOLEAN NOT NULL DEFAULT true,
 UNIQUE ("tenantId","id"), CHECK ("endsAt">"startsAt")
);
CREATE INDEX ON "canteen_slots" ("tenantId","startsAt");
CREATE TABLE "canteen_settlements" (
 "id" VARCHAR(24) PRIMARY KEY, "tenantId" VARCHAR(24) NOT NULL REFERENCES "tenants"("id"),
 "staffId" VARCHAR(24) NOT NULL, "day" TEXT NOT NULL, "expectedPaise" INTEGER NOT NULL,
 "countedPaise" INTEGER NOT NULL CHECK ("countedPaise">=0), "status" TEXT NOT NULL DEFAULT 'pending',
 "approvedById" VARCHAR(24), "note" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL, UNIQUE ("tenantId","staffId","day"), UNIQUE ("tenantId","id")
);
CREATE TABLE "canteen_stock_changes" (
 "id" VARCHAR(24) PRIMARY KEY, "tenantId" VARCHAR(24) NOT NULL REFERENCES "tenants"("id"),
 "productId" VARCHAR(24) NOT NULL, "quantity" INTEGER NOT NULL, "reason" TEXT NOT NULL,
 "createdById" VARCHAR(24) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ON "canteen_stock_changes" ("tenantId","createdAt");
ALTER TABLE "canteen_products" ADD COLUMN "imageUrl" TEXT, ADD COLUMN "dietary" TEXT NOT NULL DEFAULT 'unspecified',
 ADD COLUMN "schedule" JSONB NOT NULL DEFAULT '[]', ADD COLUMN "lowStockThreshold" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "canteen_orders" ADD COLUMN "requestKey" TEXT, ADD COLUMN "requestHash" TEXT, ADD COLUMN "pickupCode" TEXT,
 ADD COLUMN "slotId" VARCHAR(24), ADD COLUMN "preparedAt" TIMESTAMP(3), ADD COLUMN "collectedAt" TIMESTAMP(3),
 ADD COLUMN "cancelledAt" TIMESTAMP(3), ADD COLUMN "cancelReason" TEXT;
CREATE UNIQUE INDEX ON "canteen_orders" ("tenantId","requestKey");
UPDATE "canteen_orders" SET "paymentMode"='counter_cash' WHERE "paymentMode" IN ('counter','cash');
UPDATE "canteen_orders" SET "paymentMode"='counter_upi' WHERE "paymentMode"='upi';
UPDATE "canteen_orders" SET "status"='collected' WHERE "status"='completed';
