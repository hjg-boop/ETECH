-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "partnerId" VARCHAR(24),
ADD COLUMN     "partnerNotes" TEXT;

-- AlterTable
ALTER TABLE "platform_admins" ADD COLUMN     "disabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isPartner" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "partner_invites" (
    "id" VARCHAR(24) NOT NULL,
    "partnerId" VARCHAR(24) NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "partner_invites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "partner_invites_codeHash_key" ON "partner_invites"("codeHash");

-- CreateIndex
CREATE INDEX "partner_invites_partnerId_createdAt_idx" ON "partner_invites"("partnerId", "createdAt");

-- CreateIndex
CREATE INDEX "tenants_partnerId_idx" ON "tenants"("partnerId");

-- AddForeignKey
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "platform_admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_invites" ADD CONSTRAINT "partner_invites_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "platform_admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

