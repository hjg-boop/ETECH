CREATE TABLE "platform_support_tickets" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "requesterId" VARCHAR(24) NOT NULL,
    "subject" VARCHAR(160) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "priority" VARCHAR(16) NOT NULL DEFAULT 'normal',
    "status" VARCHAR(24) NOT NULL DEFAULT 'open',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "platform_support_tickets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "platform_support_tickets_priority_check" CHECK ("priority" IN ('normal', 'high', 'urgent')),
    CONSTRAINT "platform_support_tickets_status_check" CHECK ("status" IN ('open', 'waiting_college', 'resolved')),
    CONSTRAINT "platform_support_tickets_category_check" CHECK ("category" IN ('account', 'billing', 'technical', 'data', 'other'))
);

CREATE TABLE "platform_support_messages" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "ticketId" VARCHAR(24) NOT NULL,
    "authorType" VARCHAR(16) NOT NULL,
    "authorUserId" VARCHAR(24),
    "authorPlatformAdminId" VARCHAR(24),
    "authorName" VARCHAR(120) NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "platform_support_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "platform_support_messages_author_check" CHECK (
      ("authorType" = 'college' AND "authorUserId" IS NOT NULL AND "authorPlatformAdminId" IS NULL)
      OR ("authorType" = 'platform' AND "authorUserId" IS NULL AND "authorPlatformAdminId" IS NOT NULL)
    )
);

CREATE UNIQUE INDEX "platform_support_tickets_tenantId_id_key" ON "platform_support_tickets"("tenantId", "id");
CREATE INDEX "platform_support_tickets_tenantId_status_updatedAt_idx" ON "platform_support_tickets"("tenantId", "status", "updatedAt");
CREATE INDEX "platform_support_messages_tenantId_ticketId_createdAt_idx" ON "platform_support_messages"("tenantId", "ticketId", "createdAt");

ALTER TABLE "platform_support_tickets" ADD CONSTRAINT "platform_support_tickets_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "platform_support_tickets" ADD CONSTRAINT "platform_support_tickets_tenantId_requesterId_fkey"
  FOREIGN KEY ("tenantId", "requesterId") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "platform_support_messages" ADD CONSTRAINT "platform_support_messages_tenantId_ticketId_fkey"
  FOREIGN KEY ("tenantId", "ticketId") REFERENCES "platform_support_tickets"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "platform_support_messages" ADD CONSTRAINT "platform_support_messages_tenantId_authorUserId_fkey"
  FOREIGN KEY ("tenantId", "authorUserId") REFERENCES "users"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "platform_support_messages" ADD CONSTRAINT "platform_support_messages_authorPlatformAdminId_fkey"
  FOREIGN KEY ("authorPlatformAdminId") REFERENCES "platform_admins"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
