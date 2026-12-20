
CREATE TABLE "messaging_consents" (
 "tenantId" VARCHAR(24) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
 "studentId" VARCHAR(24) NOT NULL,
 "channel" TEXT NOT NULL, "granted" BOOLEAN NOT NULL,
 "recordedBy" VARCHAR(24) NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("tenantId","studentId","channel"),
 FOREIGN KEY ("tenantId","studentId") REFERENCES "students"("tenantId","id") ON DELETE CASCADE
);
CREATE FUNCTION immutable_etech_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' AND pg_trigger_depth()>1 THEN RETURN OLD; END IF;
 RAISE EXCEPTION 'Audit records are append-only';
END $$;
CREATE TRIGGER audit_immutable BEFORE UPDATE OR DELETE ON "audit_logs"
 FOR EACH ROW EXECUTE FUNCTION immutable_etech_audit();
