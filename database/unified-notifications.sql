BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE notifications
ADD COLUMN IF NOT EXISTS source
TEXT NOT NULL DEFAULT 'hardware';

ALTER TABLE notifications
ADD COLUMN IF NOT EXISTS source_id TEXT;

ALTER TABLE notifications
ALTER COLUMN device_id DROP NOT NULL;

ALTER TABLE notifications
ADD CONSTRAINT notifications_source_check
CHECK (
    (
        source = 'hardware'
        AND device_id IS NOT NULL
    )
    OR
    (
        source IN ('application', 'integration')
        AND device_id IS NULL
        AND source_id IS NOT NULL
    )
);

CREATE INDEX IF NOT EXISTS idx_notifications_source
ON notifications (source, timestamp DESC);

CREATE TABLE IF NOT EXISTS application_monitoring_state (
    state_key TEXT PRIMARY KEY,
    state JSONB NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
