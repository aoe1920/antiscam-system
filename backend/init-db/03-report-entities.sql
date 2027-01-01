ALTER TABLE scam_reports ADD COLUMN IF NOT EXISTS reporter_hash VARCHAR(64);

-- Entities an administrator confirmed in a report besides its main one, which stays in scam_reports.
CREATE TABLE IF NOT EXISTS report_entities (
    report_id UUID NOT NULL REFERENCES scam_reports(id) ON DELETE CASCADE,
    entity_type VARCHAR(30) NOT NULL CHECK (entity_type IN ('bank_account', 'phone_number', 'domain', 'social_profile')),
    entity_value VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (report_id, entity_type, entity_value)
);

CREATE INDEX IF NOT EXISTS idx_report_entities_value ON report_entities(entity_type, entity_value);
