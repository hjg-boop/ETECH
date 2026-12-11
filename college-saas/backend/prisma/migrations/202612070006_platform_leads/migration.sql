CREATE TABLE "platform_leads" (
    "id" VARCHAR(24) NOT NULL,
    "collegeName" VARCHAR(160) NOT NULL,
    "contactName" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "phone" VARCHAR(32),
    "interest" VARCHAR(24) NOT NULL DEFAULT 'demo',
    "message" TEXT,
    "stage" VARCHAR(24) NOT NULL DEFAULT 'new',
    "internalNotes" TEXT,
    "nextFollowUpAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "platform_leads_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "platform_leads_interest_check" CHECK ("interest" IN ('demo', 'signup', 'sales')),
    CONSTRAINT "platform_leads_stage_check" CHECK ("stage" IN ('new', 'contacted', 'demo_scheduled', 'trial_started', 'converted', 'closed'))
);

CREATE INDEX "platform_leads_stage_updatedAt_idx" ON "platform_leads"("stage", "updatedAt");
CREATE INDEX "platform_leads_email_createdAt_idx" ON "platform_leads"("email", "createdAt");
