CREATE TABLE "campus_budgets" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "fiscalYear" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "department" TEXT,
  "approvedAmount" DECIMAL(12,2) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "createdById" VARCHAR(24) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "campus_budgets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campus_budgets_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "campus_budgets_tenantId_id_key" ON "campus_budgets"("tenantId", "id");
CREATE INDEX "campus_budgets_tenantId_fiscalYear_status_idx" ON "campus_budgets"("tenantId", "fiscalYear", "status");

CREATE TABLE "campus_budget_entries" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "budgetId" VARCHAR(24) NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "spentOn" DATE NOT NULL,
  "enteredById" VARCHAR(24) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "campus_budget_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campus_budget_entries_budget_fkey" FOREIGN KEY ("tenantId", "budgetId") REFERENCES "campus_budgets"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "campus_budget_entries_tenantId_id_key" ON "campus_budget_entries"("tenantId", "id");
CREATE INDEX "campus_budget_entries_tenantId_budgetId_spentOn_idx" ON "campus_budget_entries"("tenantId", "budgetId", "spentOn");

CREATE TABLE "canteen_products" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "price" DECIMAL(10,2) NOT NULL,
  "available" BOOLEAN NOT NULL DEFAULT true,
  "stock" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "canteen_products_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "canteen_products_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "canteen_products_tenantId_id_key" ON "canteen_products"("tenantId", "id");
CREATE INDEX "canteen_products_tenantId_available_category_idx" ON "canteen_products"("tenantId", "available", "category");

CREATE TABLE "canteen_orders" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "studentId" VARCHAR(24),
  "orderNumber" TEXT NOT NULL,
  "items" JSONB NOT NULL,
  "total" DECIMAL(10,2) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'placed',
  "paymentMode" TEXT NOT NULL DEFAULT 'counter',
  "createdById" VARCHAR(24) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "canteen_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "canteen_orders_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "canteen_orders_tenantId_id_key" ON "canteen_orders"("tenantId", "id");
CREATE UNIQUE INDEX "canteen_orders_tenantId_orderNumber_key" ON "canteen_orders"("tenantId", "orderNumber");
CREATE INDEX "canteen_orders_tenantId_status_createdAt_idx" ON "canteen_orders"("tenantId", "status", "createdAt");

CREATE TABLE "campus_devices" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "deviceCode" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "lastSeenAt" TIMESTAMP(3),
  "createdById" VARCHAR(24) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "campus_devices_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campus_devices_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "campus_devices_deviceCode_key" ON "campus_devices"("deviceCode");
CREATE UNIQUE INDEX "campus_devices_tenantId_id_key" ON "campus_devices"("tenantId", "id");
CREATE INDEX "campus_devices_tenantId_active_idx" ON "campus_devices"("tenantId", "active");

CREATE TABLE "campus_device_events" (
  "id" VARCHAR(24) NOT NULL,
  "tenantId" VARCHAR(24) NOT NULL,
  "deviceId" VARCHAR(24) NOT NULL,
  "externalId" TEXT NOT NULL,
  "identifier" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL,
  "outcome" TEXT NOT NULL DEFAULT 'recorded',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "campus_device_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campus_device_events_device_fkey" FOREIGN KEY ("tenantId", "deviceId") REFERENCES "campus_devices"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "campus_device_events_tenantId_deviceId_externalId_key" ON "campus_device_events"("tenantId", "deviceId", "externalId");
CREATE INDEX "campus_device_events_tenantId_occurredAt_idx" ON "campus_device_events"("tenantId", "occurredAt");
