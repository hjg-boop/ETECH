CREATE TABLE "platform_messaging_config" (
    "id" VARCHAR(32) NOT NULL DEFAULT 'global',
    "encryptedSettings" TEXT NOT NULL,
    "updatedById" VARCHAR(24),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "platform_messaging_config_pkey" PRIMARY KEY ("id")
);
