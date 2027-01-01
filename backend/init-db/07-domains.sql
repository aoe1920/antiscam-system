CREATE TABLE IF NOT EXISTS official_domains (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    domain VARCHAR(255) UNIQUE NOT NULL,
    note VARCHAR(200) NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE malicious_domains ADD COLUMN IF NOT EXISTS live_status VARCHAR(10) NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE malicious_domains ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMP WITH TIME ZONE;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'malicious_domains_live_status_check') THEN
        ALTER TABLE malicious_domains
            ADD CONSTRAINT malicious_domains_live_status_check CHECK (live_status IN ('UNKNOWN', 'ALIVE', 'DEAD'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_malicious_domains_check ON malicious_domains(last_checked_at) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_lookup_history_user_time ON lookup_history(user_id, created_at DESC, id DESC);
