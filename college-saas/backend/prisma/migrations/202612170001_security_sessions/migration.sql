
ALTER TABLE "tenants" ADD COLUMN "adminMfaRequired" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "users"
 ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN "mfaSecretEnc" TEXT,
 ADD COLUMN "mfaPendingSecretEnc" TEXT,
 ADD COLUMN "mfaPendingExpires" TIMESTAMP(3),
 ADD COLUMN "mfaRecoveryHashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
 ADD COLUMN "mfaLastStep" INTEGER;

ALTER TABLE "platform_admins"
 ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN "mfaSecretEnc" TEXT,
 ADD COLUMN "mfaPendingSecretEnc" TEXT,
 ADD COLUMN "mfaPendingExpires" TIMESTAMP(3),
 ADD COLUMN "mfaRecoveryHashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
 ADD COLUMN "mfaLastStep" INTEGER;

-- Database trigger also covers bulk updates and administrative changes.
CREATE FUNCTION revoke_etech_sessions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.password IS DISTINCT FROM OLD.password
 OR (to_jsonb(NEW)->'role') IS DISTINCT FROM (to_jsonb(OLD)->'role')
 OR (to_jsonb(NEW)->'status') IS DISTINCT FROM (to_jsonb(OLD)->'status')
 OR NEW."mfaEnabled" IS DISTINCT FROM OLD."mfaEnabled"
 THEN NEW."tokenVersion" := GREATEST(NEW."tokenVersion", OLD."tokenVersion" + 1);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER users_revoke_sessions BEFORE UPDATE ON "users"
 FOR EACH ROW EXECUTE FUNCTION revoke_etech_sessions();
CREATE TRIGGER platform_revoke_sessions BEFORE UPDATE ON "platform_admins"
 FOR EACH ROW EXECUTE FUNCTION revoke_etech_sessions();
