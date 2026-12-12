ALTER TABLE "admission_enquiries" ADD COLUMN "followUpAt" TIMESTAMP(3), ADD COLUMN "lastContactAt" TIMESTAMP(3), ADD COLUMN "assignedToId" VARCHAR(24);
CREATE INDEX "admission_enquiries_tenantId_followUpAt_idx" ON "admission_enquiries"("tenantId", "followUpAt");

CREATE TABLE "campus_inventory_items" (
  "id" VARCHAR(24) NOT NULL, "tenantId" VARCHAR(24) NOT NULL, "sku" TEXT NOT NULL,
  "name" TEXT NOT NULL, "category" TEXT NOT NULL, "unit" TEXT NOT NULL DEFAULT 'unit',
  "quantity" INTEGER NOT NULL DEFAULT 0, "reorderLevel" INTEGER NOT NULL DEFAULT 0,
  "unitCost" DECIMAL(12,2) NOT NULL DEFAULT 0, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "campus_inventory_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campus_inventory_items_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "campus_inventory_items_tenantId_id_key" ON "campus_inventory_items"("tenantId", "id");
CREATE UNIQUE INDEX "campus_inventory_items_tenantId_sku_key" ON "campus_inventory_items"("tenantId", "sku");
CREATE INDEX "campus_inventory_items_tenantId_category_idx" ON "campus_inventory_items"("tenantId", "category");

CREATE TABLE "campus_purchase_orders" (
  "id" VARCHAR(24) NOT NULL, "tenantId" VARCHAR(24) NOT NULL, "orderNumber" TEXT NOT NULL,
  "supplier" TEXT NOT NULL, "lines" JSONB NOT NULL, "total" DECIMAL(12,2) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft', "orderedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "receivedAt" TIMESTAMP(3), "createdById" VARCHAR(24) NOT NULL,
  CONSTRAINT "campus_purchase_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campus_purchase_orders_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "campus_purchase_orders_tenantId_id_key" ON "campus_purchase_orders"("tenantId", "id");
CREATE UNIQUE INDEX "campus_purchase_orders_tenantId_orderNumber_key" ON "campus_purchase_orders"("tenantId", "orderNumber");
CREATE INDEX "campus_purchase_orders_tenantId_status_orderedAt_idx" ON "campus_purchase_orders"("tenantId", "status", "orderedAt");

CREATE TABLE "campus_ledger_entries" (
  "id" VARCHAR(24) NOT NULL, "tenantId" VARCHAR(24) NOT NULL, "entryNumber" TEXT NOT NULL,
  "account" TEXT NOT NULL, "direction" TEXT NOT NULL, "category" TEXT NOT NULL,
  "memo" TEXT NOT NULL, "reference" TEXT, "amount" DECIMAL(12,2) NOT NULL,
  "occurredAt" DATE NOT NULL, "reconciledAt" TIMESTAMP(3), "createdById" VARCHAR(24) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "campus_ledger_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campus_ledger_entries_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "campus_ledger_entries_tenantId_id_key" ON "campus_ledger_entries"("tenantId", "id");
CREATE UNIQUE INDEX "campus_ledger_entries_tenantId_entryNumber_key" ON "campus_ledger_entries"("tenantId", "entryNumber");
CREATE INDEX "campus_ledger_entries_tenantId_occurredAt_direction_idx" ON "campus_ledger_entries"("tenantId", "occurredAt", "direction");
CREATE INDEX "campus_ledger_entries_tenantId_reconciledAt_idx" ON "campus_ledger_entries"("tenantId", "reconciledAt");

CREATE TABLE "campus_events" (
  "id" VARCHAR(24) NOT NULL, "tenantId" VARCHAR(24) NOT NULL, "title" TEXT NOT NULL,
  "details" TEXT, "location" TEXT NOT NULL, "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL, "capacity" INTEGER, "published" BOOLEAN NOT NULL DEFAULT false,
  "createdById" VARCHAR(24) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "campus_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campus_events_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "campus_events_tenantId_id_key" ON "campus_events"("tenantId", "id");
CREATE INDEX "campus_events_tenantId_published_startsAt_idx" ON "campus_events"("tenantId", "published", "startsAt");

CREATE TABLE "campus_event_registrations" (
  "id" VARCHAR(24) NOT NULL, "tenantId" VARCHAR(24) NOT NULL, "eventId" VARCHAR(24) NOT NULL,
  "userId" VARCHAR(24) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "campus_event_registrations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campus_event_registrations_event_fkey" FOREIGN KEY ("tenantId", "eventId") REFERENCES "campus_events"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "campus_event_registrations_tenantId_eventId_userId_key" ON "campus_event_registrations"("tenantId", "eventId", "userId");
CREATE INDEX "campus_event_registrations_tenantId_userId_createdAt_idx" ON "campus_event_registrations"("tenantId", "userId", "createdAt");

CREATE TABLE "feedback_surveys" (
  "id" VARCHAR(24) NOT NULL, "tenantId" VARCHAR(24) NOT NULL, "title" TEXT NOT NULL,
  "question" TEXT NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true, "closesAt" TIMESTAMP(3),
  "createdById" VARCHAR(24) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "feedback_surveys_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "feedback_surveys_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "feedback_surveys_tenantId_id_key" ON "feedback_surveys"("tenantId", "id");
CREATE INDEX "feedback_surveys_tenantId_active_createdAt_idx" ON "feedback_surveys"("tenantId", "active", "createdAt");

CREATE TABLE "feedback_responses" (
  "id" VARCHAR(24) NOT NULL, "tenantId" VARCHAR(24) NOT NULL, "surveyId" VARCHAR(24) NOT NULL,
  "userId" VARCHAR(24) NOT NULL, "rating" INTEGER, "comment" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "feedback_responses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "feedback_responses_survey_fkey" FOREIGN KEY ("tenantId", "surveyId") REFERENCES "feedback_surveys"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "feedback_responses_tenantId_surveyId_userId_key" ON "feedback_responses"("tenantId", "surveyId", "userId");
CREATE INDEX "feedback_responses_tenantId_surveyId_createdAt_idx" ON "feedback_responses"("tenantId", "surveyId", "createdAt");
