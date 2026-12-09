BEGIN;

-- ========================================
-- DEVICE REGISTRY
-- ========================================

CREATE TABLE IF NOT EXISTS devices (
    device_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    host TEXT NOT NULL,
    category TEXT,
    connection_type TEXT,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    monitoring_state JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ========================================
-- HISTORICAL DEVICE METRICS
-- ========================================

CREATE TABLE IF NOT EXISTS device_metrics (
    device_id TEXT NOT NULL
        REFERENCES devices(device_id),
    checked_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL,
    health TEXT NOT NULL,
    cpu_percent DOUBLE PRECISION,
    ram_percent DOUBLE PRECISION,
    ram_total_mb DOUBLE PRECISION,
    ram_used_mb DOUBLE PRECISION,
    disk_percent DOUBLE PRECISION,
    disk_total_gb DOUBLE PRECISION,
    disk_free_gb DOUBLE PRECISION,
    temperature_c DOUBLE PRECISION,
    uptime_seconds BIGINT,
    collection_ms INTEGER,
    consecutive_failures INTEGER,
    metrics_stale BOOLEAN NOT NULL DEFAULT FALSE,
    error_message TEXT,
    issues JSONB NOT NULL DEFAULT '[]',
    PRIMARY KEY (device_id, checked_at)
);

CREATE INDEX IF NOT EXISTS idx_metrics_time
ON device_metrics(checked_at DESC);

-- ========================================
-- HISTORICAL SERVICE STATUS
-- ========================================

CREATE TABLE IF NOT EXISTS service_metrics (
    device_id TEXT NOT NULL,
    checked_at TIMESTAMPTZ NOT NULL,
    service_name TEXT NOT NULL,
    status TEXT NOT NULL,
    PRIMARY KEY (
        device_id,
        checked_at,
        service_name
    ),
    FOREIGN KEY (device_id, checked_at)
        REFERENCES device_metrics(device_id, checked_at)
        ON DELETE CASCADE
);

-- ========================================
-- PERSISTENT NOTIFICATIONS
-- ========================================

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY,
    device_id TEXT NOT NULL
        REFERENCES devices(device_id),
    device_name TEXT NOT NULL,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    read BOOLEAN NOT NULL DEFAULT FALSE,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_time
ON notifications(timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_unread
ON notifications(timestamp DESC)
WHERE read = FALSE;

-- ========================================
-- DEVICE EVENTS
-- ========================================

CREATE TABLE IF NOT EXISTS device_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,
    device_id TEXT NOT NULL
        REFERENCES devices(device_id),
    event_type TEXT NOT NULL,
    message TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}',
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_device_events_time
ON device_events(device_id, timestamp DESC);

-- ========================================
-- COLLECTION CYCLE LOGS
-- ========================================

CREATE TABLE IF NOT EXISTS collection_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,
    started_at TIMESTAMPTZ NOT NULL,
    completed_at TIMESTAMPTZ,
    total_devices INTEGER NOT NULL DEFAULT 0,
    online_devices INTEGER NOT NULL DEFAULT 0,
    unstable_devices INTEGER NOT NULL DEFAULT 0,
    unreachable_devices INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER,
    status TEXT NOT NULL,
    error_message TEXT
);

CREATE INDEX IF NOT EXISTS idx_collection_logs_time
ON collection_logs(started_at DESC);

COMMIT;
