
ALTER TABLE "messaging_consents" ADD COLUMN "evidence" TEXT;
CREATE TRIGGER platform_audit_immutable BEFORE UPDATE OR DELETE ON "platform_audits"
 FOR EACH ROW EXECUTE FUNCTION immutable_etech_audit();
