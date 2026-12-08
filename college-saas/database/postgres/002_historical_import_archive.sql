CREATE TABLE IF NOT EXISTS historical_import_records (
  source_model text NOT NULL,
  source_id text NOT NULL,
  tenant_id text NULL,
  payload jsonb NOT NULL,
  source_created_at timestamptz NULL,
  source_updated_at timestamptz NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_model, source_id)
);
CREATE INDEX IF NOT EXISTS idx_historical_import_records_tenant_model
  ON historical_import_records (tenant_id, source_model);
CREATE INDEX IF NOT EXISTS idx_historical_import_records_model
  ON historical_import_records (source_model);
CREATE INDEX IF NOT EXISTS idx_historical_import_records_payload_gin
  ON historical_import_records USING gin (payload jsonb_path_ops);
