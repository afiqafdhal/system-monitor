BEGIN;

CREATE TABLE IF NOT EXISTS device_metrics_hourly (
    device_id TEXT NOT NULL
        REFERENCES devices(device_id),

    hour_start TIMESTAMPTZ NOT NULL,

    sample_count INTEGER NOT NULL,

    online_count INTEGER NOT NULL,
    unstable_count INTEGER NOT NULL,
    unreachable_count INTEGER NOT NULL,

    healthy_count INTEGER NOT NULL,
    warning_count INTEGER NOT NULL,
    critical_count INTEGER NOT NULL,

    cpu_avg DOUBLE PRECISION,
    cpu_min DOUBLE PRECISION,
    cpu_max DOUBLE PRECISION,

    ram_avg DOUBLE PRECISION,
    ram_min DOUBLE PRECISION,
    ram_max DOUBLE PRECISION,

    disk_avg DOUBLE PRECISION,
    disk_min DOUBLE PRECISION,
    disk_max DOUBLE PRECISION,

    temperature_avg DOUBLE PRECISION,
    temperature_min DOUBLE PRECISION,
    temperature_max DOUBLE PRECISION,

    collection_ms_avg DOUBLE PRECISION,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (device_id, hour_start)
);

CREATE INDEX IF NOT EXISTS idx_hourly_metrics_time
ON device_metrics_hourly(hour_start DESC);

COMMIT;
