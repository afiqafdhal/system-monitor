BEGIN;

CREATE TABLE incidents (
    id UUID PRIMARY KEY,

    source TEXT NOT NULL CHECK (
        source IN ('hardware', 'application', 'integration')
    ),

    source_id TEXT NOT NULL,
    source_name TEXT NOT NULL,
    issue_key TEXT NOT NULL,

    category TEXT NOT NULL CHECK (
        category IN (
            'hardware',
            'connectivity',
            'service',
            'application',
            'integration'
        )
    ),

    status TEXT NOT NULL DEFAULT 'open' CHECK (
        status IN ('open', 'recovered')
    ),

    current_severity TEXT NOT NULL CHECK (
        current_severity IN ('warning', 'critical')
    ),

    peak_severity TEXT NOT NULL CHECK (
        peak_severity IN ('warning', 'critical')
    ),

    message TEXT NOT NULL,

    first_detected_at TIMESTAMPTZ NOT NULL,
    last_observed_at TIMESTAMPTZ NOT NULL,
    last_confirmed_at TIMESTAMPTZ,
    recovered_at TIMESTAMPTZ,

    start_verified BOOLEAN NOT NULL DEFAULT FALSE,
    confirmed BOOLEAN NOT NULL DEFAULT TRUE,

    recovery_samples INTEGER NOT NULL DEFAULT 0
        CHECK (recovery_samples >= 0),

    observation_count INTEGER NOT NULL DEFAULT 1
        CHECK (observation_count >= 1),

    latest_value DOUBLE PRECISION,
    peak_value DOUBLE PRECISION,
    unit TEXT,

    metadata JSONB NOT NULL DEFAULT '{}',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (last_observed_at >= first_detected_at),

    CHECK (
        (status = 'open' AND recovered_at IS NULL)
        OR
        (status = 'recovered' AND recovered_at IS NOT NULL)
    )
);

CREATE UNIQUE INDEX idx_incidents_unique_open
ON incidents (source, source_id, issue_key)
WHERE status = 'open';

CREATE INDEX idx_incidents_status
ON incidents (status, last_observed_at DESC);

CREATE TABLE incident_events (
    id UUID PRIMARY KEY,

    incident_id UUID NOT NULL
        REFERENCES incidents(id),

    event_type TEXT NOT NULL CHECK (
        event_type IN (
            'detected',
            'escalated',
            'deescalated',
            'recovered',
            'unverified',
            'reconfirmed'
        )
    ),

    severity TEXT CHECK (
        severity IN ('warning', 'critical')
    ),

    message TEXT NOT NULL,
    metric_value DOUBLE PRECISION,

    notification_id UUID UNIQUE,

    details JSONB NOT NULL DEFAULT '{}',

    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_incident_events_time
ON incident_events (incident_id, timestamp DESC);

COMMIT;
